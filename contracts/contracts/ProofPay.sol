// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title ProofPay: payment-to-delivery verification
/// @notice Links a payment to a specific order, then records the merchant's fulfillment claim and the
/// customer's confirmation or dispute. Payments go straight to the merchant: this contract never holds
/// funds, so it cannot refund, freeze or reverse a payment.
/// @dev Evidence and reason hashes are attestations signed by the sender's wallet. They are not proof that
/// a physical item arrived. Private order details stay off-chain; only their hash (the order commitment)
/// is stored here.
contract ProofPay is ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    enum Status {
        None, // no such invoice
        Created, // waiting for payment
        Paid, // paid, waiting for the merchant's fulfillment claim
        Fulfilled, // merchant says it was delivered, waiting for the customer
        Completed, // customer confirmed delivery
        Disputed, // customer disputed; both sides' evidence is preserved
        Cancelled // merchant cancelled before payment
    }

    struct Invoice {
        address merchant;
        address customer; // who must pay; address(0) means anyone may pay
        address token; // payment token; address(0) means native QIE
        uint256 amount; // exact amount, in the token's smallest unit
        bytes32 orderCommitment; // hash of the off-chain order details (description, terms, salt)
        address payer; // who actually paid; the only one who can confirm or dispute
        bytes32 evidenceHash; // merchant's fulfillment evidence (e.g. hash of a shipment record or file)
        bytes32 disputeReasonHash; // customer's dispute reason
        uint64 createdAt;
        uint64 paidAt;
        uint64 fulfilledAt;
        uint64 closedAt; // when it was completed, disputed or cancelled
        Status status;
    }

    /// @notice Tokens invoices may be priced in, besides native QIE. Set by the owner (e.g. QUSDC).
    mapping(address token => bool) public acceptedToken;

    mapping(uint256 invoiceId => Invoice) private invoices;
    /// @dev A merchant can't register the same order twice, so a receipt can't be duplicated or replayed.
    mapping(address merchant => mapping(bytes32 orderCommitment => uint256 invoiceId)) public invoiceOf;
    uint256 public invoiceCount;

    event TokenAccepted(address indexed token, bool accepted);
    event InvoiceCreated(uint256 indexed invoiceId, address indexed merchant, address indexed customer, address token, uint256 amount, bytes32 orderCommitment);
    event InvoicePaid(uint256 indexed invoiceId, address indexed payer, address token, uint256 amount);
    event FulfillmentSubmitted(uint256 indexed invoiceId, bytes32 evidenceHash);
    event DeliveryConfirmed(uint256 indexed invoiceId, address indexed customer);
    event DeliveryDisputed(uint256 indexed invoiceId, address indexed customer, bytes32 reasonHash);
    event InvoiceCancelled(uint256 indexed invoiceId);

    error TokenNotAccepted(address token);
    error ZeroAmount();
    error EmptyHash();
    error DuplicateOrder(uint256 existingInvoiceId);
    error UnknownInvoice(uint256 invoiceId);
    error WrongStatus(uint256 invoiceId, Status current);
    error NotMerchant();
    error NotCustomer();
    error MerchantCannotPay();
    error WrongPaymentAmount(uint256 expected, uint256 sent);
    error UnexpectedNativeValue();
    error NativeTransferFailed();
    error TokenTransferMismatch(uint256 expected, uint256 received);

    constructor(address initialOwner, address[] memory tokens) Ownable(initialOwner) {
        for (uint256 i = 0; i < tokens.length; i++) _setToken(tokens[i], true);
    }

    // ---------- admin ----------

    function setAcceptedToken(address token, bool accepted) external onlyOwner {
        _setToken(token, accepted);
    }

    function _setToken(address token, bool accepted) private {
        if (token == address(0)) revert TokenNotAccepted(token); // native QIE is always accepted
        acceptedToken[token] = accepted;
        emit TokenAccepted(token, accepted);
    }

    // ---------- merchant ----------

    /// @notice Creates an invoice for one order. The caller is the merchant who will be paid.
    /// @param customer Wallet that must pay, or address(0) to let anyone with the link pay.
    /// @param token address(0) for native QIE, or an accepted ERC-20 such as QUSDC.
    /// @param amount Exact amount due, in the token's smallest unit.
    /// @param orderCommitment Hash of the private order details kept off-chain.
    function createInvoice(address customer, address token, uint256 amount, bytes32 orderCommitment) external returns (uint256 invoiceId) {
        if (token != address(0) && !acceptedToken[token]) revert TokenNotAccepted(token);
        if (amount == 0) revert ZeroAmount();
        if (orderCommitment == bytes32(0)) revert EmptyHash();
        uint256 existing = invoiceOf[msg.sender][orderCommitment];
        if (existing != 0) revert DuplicateOrder(existing);

        invoiceId = ++invoiceCount;
        Invoice storage inv = invoices[invoiceId];
        inv.merchant = msg.sender;
        inv.customer = customer;
        inv.token = token;
        inv.amount = amount;
        inv.orderCommitment = orderCommitment;
        inv.createdAt = uint64(block.timestamp);
        inv.status = Status.Created;
        invoiceOf[msg.sender][orderCommitment] = invoiceId;

        emit InvoiceCreated(invoiceId, msg.sender, customer, token, amount, orderCommitment);
    }

    /// @notice The merchant's claim that the order was fulfilled, referencing evidence held off-chain.
    function submitFulfillment(uint256 invoiceId, bytes32 evidenceHash) external {
        Invoice storage inv = _invoice(invoiceId);
        if (msg.sender != inv.merchant) revert NotMerchant();
        _expect(invoiceId, inv, Status.Paid);
        if (evidenceHash == bytes32(0)) revert EmptyHash();
        inv.evidenceHash = evidenceHash;
        inv.fulfilledAt = uint64(block.timestamp);
        inv.status = Status.Fulfilled;
        emit FulfillmentSubmitted(invoiceId, evidenceHash);
    }

    /// @notice Cancels an invoice nobody has paid yet.
    function cancelInvoice(uint256 invoiceId) external {
        Invoice storage inv = _invoice(invoiceId);
        if (msg.sender != inv.merchant) revert NotMerchant();
        _expect(invoiceId, inv, Status.Created);
        inv.closedAt = uint64(block.timestamp);
        inv.status = Status.Cancelled;
        emit InvoiceCancelled(invoiceId);
    }

    // ---------- customer ----------

    /// @notice Pays an invoice in full, straight to the merchant. For native QIE send exactly `amount`;
    /// for an ERC-20, approve this contract for `amount` first and send no QIE.
    function payInvoice(uint256 invoiceId) external payable nonReentrant {
        Invoice storage inv = _invoice(invoiceId);
        _expect(invoiceId, inv, Status.Created);
        if (inv.customer != address(0) && msg.sender != inv.customer) revert NotCustomer();
        if (msg.sender == inv.merchant) revert MerchantCannotPay();

        // Effects before the transfer, so the invoice can't be paid twice even by a reentrant token.
        inv.payer = msg.sender;
        inv.paidAt = uint64(block.timestamp);
        inv.status = Status.Paid;

        if (inv.token == address(0)) {
            if (msg.value != inv.amount) revert WrongPaymentAmount(inv.amount, msg.value);
            (bool ok, ) = inv.merchant.call{value: msg.value}("");
            if (!ok) revert NativeTransferFailed();
        } else {
            if (msg.value != 0) revert UnexpectedNativeValue();
            IERC20 token = IERC20(inv.token);
            uint256 before = token.balanceOf(inv.merchant);
            token.safeTransferFrom(msg.sender, inv.merchant, inv.amount);
            // Fee-on-transfer or rebasing tokens would pay the merchant less than the invoice says.
            uint256 received = token.balanceOf(inv.merchant) - before;
            if (received != inv.amount) revert TokenTransferMismatch(inv.amount, received);
        }

        emit InvoicePaid(invoiceId, msg.sender, inv.token, inv.amount);
    }

    /// @notice The customer confirms the merchant's fulfillment claim. The receipt becomes Completed.
    function confirmDelivery(uint256 invoiceId) external {
        Invoice storage inv = _invoice(invoiceId);
        if (msg.sender != inv.payer) revert NotCustomer();
        _expect(invoiceId, inv, Status.Fulfilled);
        inv.closedAt = uint64(block.timestamp);
        inv.status = Status.Completed;
        emit DeliveryConfirmed(invoiceId, msg.sender);
    }

    /// @notice The customer disputes: after a fulfillment claim, or when none arrives. Both sides' records are
    /// kept for manual resolution; the payment itself can't be reversed by this contract.
    function disputeDelivery(uint256 invoiceId, bytes32 reasonHash) external {
        Invoice storage inv = _invoice(invoiceId);
        if (msg.sender != inv.payer) revert NotCustomer();
        if (inv.status != Status.Paid && inv.status != Status.Fulfilled) revert WrongStatus(invoiceId, inv.status);
        if (reasonHash == bytes32(0)) revert EmptyHash();
        inv.disputeReasonHash = reasonHash;
        inv.closedAt = uint64(block.timestamp);
        inv.status = Status.Disputed;
        emit DeliveryDisputed(invoiceId, msg.sender, reasonHash);
    }

    // ---------- reading ----------

    function getInvoice(uint256 invoiceId) external view returns (Invoice memory) {
        return _invoice(invoiceId);
    }

    function _invoice(uint256 invoiceId) private view returns (Invoice storage inv) {
        inv = invoices[invoiceId];
        if (inv.status == Status.None) revert UnknownInvoice(invoiceId);
    }

    function _expect(uint256 invoiceId, Invoice storage inv, Status wanted) private view {
        if (inv.status != wanted) revert WrongStatus(invoiceId, inv.status);
    }
}
