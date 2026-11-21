// ProofPay contract tests: every state transition, every authorization rule, and the payment safety checks
// from the security section (exact token and amount, no double payment, reentrancy, safe ERC-20 transfers).
import { expect } from "chai";
import hre from "hardhat";
import { getAddress, keccak256, parseEther, toHex, zeroAddress, zeroHash } from "viem";

const NATIVE = zeroAddress;
const Status = { None: 0, Created: 1, Paid: 2, Fulfilled: 3, Completed: 4, Disputed: 5, Cancelled: 6 };
const commit = (s: string) => keccak256(toHex(s)); // stands in for the hash of the private order details

async function deploy() {
  const [owner, merchant, customer, stranger] = await hre.viem.getWalletClients();
  const publicClient = await hre.viem.getPublicClient();
  const usdc = await hre.viem.deployContract("MockStable");
  const pp = await hre.viem.deployContract("ProofPay", [owner.account.address, [usdc.address]]);
  const as = (wallet: typeof owner) => hre.viem.getContractAt("ProofPay", pp.address, { client: { wallet } });
  return { owner, merchant, customer, stranger, publicClient, usdc, pp, as };
}

// Creates an invoice as the merchant and returns its id.
async function createInvoice(f: Awaited<ReturnType<typeof deploy>>, opts: { customer?: `0x${string}`; token?: `0x${string}`; amount?: bigint; order?: string } = {}) {
  const asMerchant = await f.as(f.merchant);
  const hash = await asMerchant.write.createInvoice([opts.customer ?? NATIVE, opts.token ?? NATIVE, opts.amount ?? parseEther("1"), commit(opts.order ?? "PP-1042")]);
  await f.publicClient.waitForTransactionReceipt({ hash });
  return await f.pp.read.invoiceCount();
}

describe("ProofPay", () => {
  describe("creating invoices", () => {
    it("stores the order commitment, amount and token, and emits InvoiceCreated", async () => {
      const f = await deploy();
      const id = await createInvoice(f, { token: f.usdc.address, amount: 100_000_000n });
      const inv = await f.pp.read.getInvoice([id]);
      expect(inv.merchant).to.equal(getAddress(f.merchant.account.address));
      expect(inv.amount).to.equal(100_000_000n);
      expect(inv.token).to.equal(getAddress(f.usdc.address));
      expect(inv.orderCommitment).to.equal(commit("PP-1042"));
      expect(inv.status).to.equal(Status.Created);
      const events = await f.pp.getEvents.InvoiceCreated();
      expect(events).to.have.length(1);
      expect(events[0].args.invoiceId).to.equal(id);
    });

    it("refuses tokens that aren't accepted, zero amounts and empty commitments", async () => {
      const f = await deploy();
      const m = await f.as(f.merchant);
      const fee = await hre.viem.deployContract("FeeOnTransferToken");
      await expect(m.write.createInvoice([NATIVE, fee.address, 1n, commit("a")])).to.be.rejectedWith("TokenNotAccepted");
      await expect(m.write.createInvoice([NATIVE, NATIVE, 0n, commit("a")])).to.be.rejectedWith("ZeroAmount");
      await expect(m.write.createInvoice([NATIVE, NATIVE, 1n, zeroHash])).to.be.rejectedWith("EmptyHash");
    });

    it("won't register the same order twice for one merchant (no duplicate receipts)", async () => {
      const f = await deploy();
      await createInvoice(f, { order: "PP-1042" });
      await expect(createInvoice(f, { order: "PP-1042" })).to.be.rejectedWith("DuplicateOrder");
      // A different merchant may use the same order text: commitments are scoped per merchant.
      const other = await f.as(f.stranger);
      await other.write.createInvoice([NATIVE, NATIVE, 1n, commit("PP-1042")]);
    });

    it("only the owner can change accepted tokens", async () => {
      const f = await deploy();
      const fee = await hre.viem.deployContract("FeeOnTransferToken");
      await expect((await f.as(f.merchant)).write.setAcceptedToken([fee.address, true])).to.be.rejectedWith("OwnableUnauthorizedAccount");
      await f.pp.write.setAcceptedToken([fee.address, true]);
      expect(await f.pp.read.acceptedToken([fee.address])).to.equal(true);
    });
  });

  describe("paying in native QIE", () => {
    it("sends exactly the invoice amount straight to the merchant; the contract holds nothing", async () => {
      const f = await deploy();
      const id = await createInvoice(f, { amount: parseEther("2") });
      const before = await f.publicClient.getBalance({ address: f.merchant.account.address });
      await (await f.as(f.customer)).write.payInvoice([id], { value: parseEther("2") });
      expect(await f.publicClient.getBalance({ address: f.merchant.account.address })).to.equal(before + parseEther("2"));
      expect(await f.publicClient.getBalance({ address: f.pp.address })).to.equal(0n);
      const inv = await f.pp.read.getInvoice([id]);
      expect(inv.status).to.equal(Status.Paid);
      expect(inv.payer).to.equal(getAddress(f.customer.account.address));
      expect(inv.paidAt > 0n).to.equal(true);
    });

    it("rejects too little or too much", async () => {
      const f = await deploy();
      const id = await createInvoice(f, { amount: parseEther("1") });
      const c = await f.as(f.customer);
      await expect(c.write.payInvoice([id], { value: parseEther("0.99") })).to.be.rejectedWith("WrongPaymentAmount");
      await expect(c.write.payInvoice([id], { value: parseEther("1.01") })).to.be.rejectedWith("WrongPaymentAmount");
    });

    it("can't be paid twice", async () => {
      const f = await deploy();
      const id = await createInvoice(f);
      const c = await f.as(f.customer);
      await c.write.payInvoice([id], { value: parseEther("1") });
      await expect(c.write.payInvoice([id], { value: parseEther("1") })).to.be.rejectedWith("WrongStatus");
      await expect((await f.as(f.stranger)).write.payInvoice([id], { value: parseEther("1") })).to.be.rejectedWith("WrongStatus");
    });

    it("only the designated customer can pay, and the merchant can't pay their own invoice", async () => {
      const f = await deploy();
      const id = await createInvoice(f, { customer: f.customer.account.address });
      await expect((await f.as(f.stranger)).write.payInvoice([id], { value: parseEther("1") })).to.be.rejectedWith("NotCustomer");
      const open = await createInvoice(f, { order: "PP-1043" });
      await expect((await f.as(f.merchant)).write.payInvoice([open], { value: parseEther("1") })).to.be.rejectedWith("MerchantCannotPay");
    });

    it("blocks a reentrant merchant from paying the invoice a second time", async () => {
      const f = await deploy();
      const evil = await hre.viem.deployContract("ReentrantMerchant");
      await evil.write.createInvoice([f.pp.address, NATIVE, parseEther("1"), commit("evil")]);
      const id = await f.pp.read.invoiceCount();
      await evil.write.setTarget([f.pp.address, id]);
      await (await f.as(f.customer)).write.payInvoice([id], { value: parseEther("1") });
      expect(await evil.read.attempted()).to.equal(true);
      expect(await evil.read.reentrySucceeded()).to.equal(false);
      expect((await f.pp.read.getInvoice([id])).status).to.equal(Status.Paid);
      expect(await f.publicClient.getBalance({ address: evil.address })).to.equal(parseEther("1"));
    });

    it("if the merchant can't receive QIE, the payment fails and the invoice stays unpaid", async () => {
      const f = await deploy();
      const rej = await hre.viem.deployContract("RejectingMerchant");
      await rej.write.createInvoice([f.pp.address, parseEther("1"), commit("rej")]);
      const id = await f.pp.read.invoiceCount();
      await expect((await f.as(f.customer)).write.payInvoice([id], { value: parseEther("1") })).to.be.rejectedWith("NativeTransferFailed");
      expect((await f.pp.read.getInvoice([id])).status).to.equal(Status.Created);
    });
  });

  describe("paying in a stablecoin (QUSDC)", () => {
    it("transfers the exact amount from customer to merchant after approval", async () => {
      const f = await deploy();
      const id = await createInvoice(f, { token: f.usdc.address, amount: 100_000_000n }); // 100 QUSDC at 6 decimals
      await f.usdc.write.mint([f.customer.account.address, 150_000_000n]);
      const usdcAsCustomer = await hre.viem.getContractAt("MockStable", f.usdc.address, { client: { wallet: f.customer } });
      await expect((await f.as(f.customer)).write.payInvoice([id])).to.be.rejected; // no allowance yet
      await usdcAsCustomer.write.approve([f.pp.address, 100_000_000n]);
      await (await f.as(f.customer)).write.payInvoice([id]);
      expect(await f.usdc.read.balanceOf([f.merchant.account.address])).to.equal(100_000_000n);
      expect(await f.usdc.read.balanceOf([f.customer.account.address])).to.equal(50_000_000n);
      expect(await f.usdc.read.balanceOf([f.pp.address])).to.equal(0n);
    });

    it("refuses QIE sent along with a token payment", async () => {
      const f = await deploy();
      const id = await createInvoice(f, { token: f.usdc.address, amount: 1_000_000n });
      await expect((await f.as(f.customer)).write.payInvoice([id], { value: 1n })).to.be.rejectedWith("UnexpectedNativeValue");
    });

    it("refuses fee-on-transfer tokens that would short the merchant, even if accepted", async () => {
      const f = await deploy();
      const fee = await hre.viem.deployContract("FeeOnTransferToken");
      await f.pp.write.setAcceptedToken([fee.address, true]);
      const id = await createInvoice(f, { token: fee.address, amount: 1000n });
      await fee.write.mint([f.customer.account.address, 1000n]);
      const feeAsCustomer = await hre.viem.getContractAt("FeeOnTransferToken", fee.address, { client: { wallet: f.customer } });
      await feeAsCustomer.write.approve([f.pp.address, 1000n]);
      await expect((await f.as(f.customer)).write.payInvoice([id])).to.be.rejectedWith("TokenTransferMismatch");
    });
  });

  describe("fulfillment, confirmation and disputes", () => {
    async function paid() {
      const f = await deploy();
      const id = await createInvoice(f);
      await (await f.as(f.customer)).write.payInvoice([id], { value: parseEther("1") });
      return { f, id, m: await f.as(f.merchant), c: await f.as(f.customer), s: await f.as(f.stranger) };
    }

    it("happy path: paid → merchant fulfills → customer confirms → Completed", async () => {
      const { f, id, m, c } = await paid();
      const evidence = commit("DHL tracking 1234567890");
      await m.write.submitFulfillment([id, evidence]);
      expect((await f.pp.read.getInvoice([id])).status).to.equal(Status.Fulfilled);
      await c.write.confirmDelivery([id]);
      const inv = await f.pp.read.getInvoice([id]);
      expect(inv.status).to.equal(Status.Completed);
      expect(inv.evidenceHash).to.equal(evidence);
      expect(inv.closedAt >= inv.fulfilledAt && inv.fulfilledAt >= inv.paidAt).to.equal(true);
    });

    it("only the merchant can submit fulfillment, only once, only after payment, with evidence", async () => {
      const { f, id, m, s } = await paid();
      await expect(s.write.submitFulfillment([id, commit("x")])).to.be.rejectedWith("NotMerchant");
      await expect(m.write.submitFulfillment([id, zeroHash])).to.be.rejectedWith("EmptyHash");
      await m.write.submitFulfillment([id, commit("x")]);
      await expect(m.write.submitFulfillment([id, commit("y")])).to.be.rejectedWith("WrongStatus");
      const unpaid = await createInvoice(f, { order: "PP-2" });
      await expect(m.write.submitFulfillment([unpaid, commit("x")])).to.be.rejectedWith("WrongStatus");
    });

    it("only the payer can confirm, and only after a fulfillment claim (steps can't be skipped)", async () => {
      const { id, m, c, s } = await paid();
      await expect(c.write.confirmDelivery([id])).to.be.rejectedWith("WrongStatus");
      await m.write.submitFulfillment([id, commit("x")]);
      await expect(s.write.confirmDelivery([id])).to.be.rejectedWith("NotCustomer");
      await expect(m.write.confirmDelivery([id])).to.be.rejectedWith("NotCustomer");
      await c.write.confirmDelivery([id]);
    });

    it("the payer can dispute after the merchant's claim; both sides' evidence is kept", async () => {
      const { f, id, m, c } = await paid();
      await m.write.submitFulfillment([id, commit("shipped")]);
      await expect(c.write.disputeDelivery([id, zeroHash])).to.be.rejectedWith("EmptyHash");
      await c.write.disputeDelivery([id, commit("box arrived empty")]);
      const inv = await f.pp.read.getInvoice([id]);
      expect(inv.status).to.equal(Status.Disputed);
      expect(inv.evidenceHash).to.equal(commit("shipped"));
      expect(inv.disputeReasonHash).to.equal(commit("box arrived empty"));
      await expect(c.write.confirmDelivery([id])).to.be.rejectedWith("WrongStatus"); // disputes are final on-chain
    });

    it("the payer can dispute when no fulfillment claim ever arrives; others can't dispute", async () => {
      const { f, id, m, c, s } = await paid();
      await expect(s.write.disputeDelivery([id, commit("x")])).to.be.rejectedWith("NotCustomer");
      await c.write.disputeDelivery([id, commit("never delivered")]);
      expect((await f.pp.read.getInvoice([id])).status).to.equal(Status.Disputed);
      await expect(m.write.submitFulfillment([id, commit("late")])).to.be.rejectedWith("WrongStatus");
    });

    it("completed orders can't be disputed afterwards", async () => {
      const { id, m, c } = await paid();
      await m.write.submitFulfillment([id, commit("x")]);
      await c.write.confirmDelivery([id]);
      await expect(c.write.disputeDelivery([id, commit("changed my mind")])).to.be.rejectedWith("WrongStatus");
    });
  });

  describe("cancelling", () => {
    it("the merchant can cancel only an unpaid invoice; a cancelled invoice can't be paid", async () => {
      const f = await deploy();
      const id = await createInvoice(f);
      await expect((await f.as(f.stranger)).write.cancelInvoice([id])).to.be.rejectedWith("NotMerchant");
      await (await f.as(f.merchant)).write.cancelInvoice([id]);
      expect((await f.pp.read.getInvoice([id])).status).to.equal(Status.Cancelled);
      await expect((await f.as(f.customer)).write.payInvoice([id], { value: parseEther("1") })).to.be.rejectedWith("WrongStatus");

      const paidId = await createInvoice(f, { order: "PP-9" });
      await (await f.as(f.customer)).write.payInvoice([paidId], { value: parseEther("1") });
      await expect((await f.as(f.merchant)).write.cancelInvoice([paidId])).to.be.rejectedWith("WrongStatus");
    });

    it("unknown invoices are rejected everywhere", async () => {
      const f = await deploy();
      await expect(f.pp.read.getInvoice([99n])).to.be.rejectedWith("UnknownInvoice");
      await expect((await f.as(f.customer)).write.payInvoice([99n], { value: 1n })).to.be.rejectedWith("UnknownInvoice");
    });
  });

  it("the document's example: invoice PP-1042, a laptop for 100 QUSDC, paid, shipped, confirmed", async () => {
    const f = await deploy();
    const id = await createInvoice(f, { token: f.usdc.address, amount: 100_000_000n, customer: f.customer.account.address, order: "PP-1042 Laptop" });
    await f.usdc.write.mint([f.customer.account.address, 100_000_000n]);
    await (await hre.viem.getContractAt("MockStable", f.usdc.address, { client: { wallet: f.customer } })).write.approve([f.pp.address, 100_000_000n]);
    await (await f.as(f.customer)).write.payInvoice([id]);
    await (await f.as(f.merchant)).write.submitFulfillment([id, commit("Shipping claim: courier waybill PP-1042")]);
    await (await f.as(f.customer)).write.confirmDelivery([id]);
    expect((await f.pp.read.getInvoice([id])).status).to.equal(Status.Completed);
    const kinds = [
      (await f.pp.getEvents.InvoicePaid({}, { fromBlock: 0n })).length,
      (await f.pp.getEvents.FulfillmentSubmitted({}, { fromBlock: 0n })).length,
      (await f.pp.getEvents.DeliveryConfirmed({}, { fromBlock: 0n })).length,
    ];
    expect(kinds).to.deep.equal([1, 1, 1]);
  });
});
