// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Test-only contracts for the ProofPay tests. Not deployed.
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

interface IProofPay {
    function payInvoice(uint256 invoiceId) external payable;
}

/// A 6-decimal stablecoin, like QUSDC is expected to be.
contract MockStable is ERC20 {
    constructor() ERC20("Mock USD Coin", "mUSDC") {}
    function decimals() public pure override returns (uint8) { return 6; }
    function mint(address to, uint256 amount) external { _mint(to, amount); }
}

/// Takes a 1% fee on every transfer, so the merchant would receive less than the invoice says.
contract FeeOnTransferToken is ERC20 {
    constructor() ERC20("Fee Token", "FEE") {}
    function mint(address to, uint256 amount) external { _mint(to, amount); }
    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0)) {
            uint256 fee = value / 100;
            super._update(from, address(0xdead), fee);
            super._update(from, to, value - fee);
        } else {
            super._update(from, to, value);
        }
    }
}

/// A merchant contract that tries to pay the same invoice again while receiving the first payment.
contract ReentrantMerchant {
    IProofPay public proofPay;
    uint256 public target;
    bool public attempted;
    bool public reentrySucceeded;
    function setTarget(address pp, uint256 invoiceId) external { proofPay = IProofPay(pp); target = invoiceId; }
    receive() external payable {
        if (attempted) return;
        attempted = true;
        try proofPay.payInvoice{value: msg.value}(target) { reentrySucceeded = true; } catch {}
    }
    function createInvoice(address pp, address token, uint256 amount, bytes32 commitment) external returns (uint256) {
        (bool ok, bytes memory out) = pp.call(abi.encodeWithSignature("createInvoice(address,address,uint256,bytes32)", address(0), token, amount, commitment));
        require(ok, "create failed");
        return abi.decode(out, (uint256));
    }
}

/// A merchant that can't receive native QIE.
contract RejectingMerchant {
    function createInvoice(address pp, uint256 amount, bytes32 commitment) external returns (uint256) {
        (bool ok, bytes memory out) = pp.call(abi.encodeWithSignature("createInvoice(address,address,uint256,bytes32)", address(0), address(0), amount, commitment));
        require(ok, "create failed");
        return abi.decode(out, (uint256));
    }
    receive() external payable { revert("no thanks"); }
}
