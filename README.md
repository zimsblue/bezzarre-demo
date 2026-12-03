# Bezzarre

Build a functional marketplace transaction system with a real backend and database integration.

The main goal is to create a working transaction flow using Midtrans Sandbox, not a fake/demo payment UI.

CORE SYSTEM:

Marketplace product system

User accounts

Wallet system

Order system

Transaction history

Midtrans Sandbox payment integration

Midtrans webhook/notification handling

Refund system

Database persistence

PAYMENT:
Use Midtrans Sandbox as the payment gateway.

The system must:

Create a transaction from the backend.

Send the transaction to Midtrans Sandbox.

Allow the user to complete a sandbox payment.

Receive Midtrans payment notifications/webhooks.

Verify the payment status on the backend.

Update the related transaction and order automatically.

Prevent the same payment notification from being processed twice.

Never expose the Midtrans Server Key or other secret credentials in the frontend.

WALLET:
Create an internal marketplace wallet for every user.

The wallet must support:

Current balance

Top up

Payment using wallet balance

Refund back to wallet

Wallet transaction history

Every wallet balance change must create a transaction record.

Example:

TOP UP:
User → Midtrans Sandbox → Payment Success → Webhook → Wallet +Rp100,000

PURCHASE:
Wallet Rp100,000 → Purchase Rp75,000 → Wallet Rp25,000

REFUND:
Refund Rp75,000 → Wallet Rp25,000 + Rp75,000 → Wallet Rp100,000

DATABASE:
Create proper database structures for at least:

users
wallets
wallet_transactions
products
orders
order_items
payments
refunds

Each financial transaction must have a unique transaction/reference ID so the entire flow can be traced.

ORDER FLOW:

User
→ Product
→ Add to Cart
→ Checkout
→ Create Order
→ Select Payment Method
→ Payment
→ Payment Verification
→ Order Paid
→ Transaction Recorded

For wallet payment:

Wallet Balance Check
→ Deduct Wallet Balance
→ Create Wallet Transaction
→ Mark Order as Paid

For Midtrans payment:

Create Payment
→ Midtrans Sandbox
→ User Payment
→ Midtrans Webhook
→ Backend Verification
→ Update Payment
→ Update Order

REFUND:
Create a refund workflow with these statuses:

REQUESTED
APPROVED
REJECTED
PROCESSING
COMPLETED

When a refund is completed:

Update the order status to REFUNDED.

Return the approved refund amount to the buyer's marketplace wallet.

Create a REFUND wallet transaction.

Prevent duplicate refunds.

DIGITAL PRODUCTS:
The system must support product types:

PHYSICAL
DIGITAL

Digital products should be configurable so that refunds can be disabled for them. This rule must be enforced by the backend, not only hidden from the frontend.

SECURITY:

Never store Midtrans Server Key directly in frontend code.

Use environment variables for secrets.

Validate all payment amounts on the backend.

Never trust the price or payment amount sent directly by the frontend.

Validate user ownership of orders and wallet transactions.

Prevent duplicate webhook processing.

Use database transactions for balance-changing operations.

Keep an auditable transaction history.

IMPORTANT:
This is not a visual mockup.

Implement the actual backend logic, API routes, database models, wallet logic, order logic, Midtrans Sandbox integration, webhook handling, and refund logic.

Use Midtrans Sandbox credentials through environment variables such as:

MIDTRANS_SERVER_KEY
MIDTRANS_CLIENT_KEY
MIDTRANS_IS_PRODUCTION=false

Do not hardcode real credentials.

The application should be structured so that switching from Midtrans Sandbox to Production later only requires changing the appropriate environment configuration, without rewriting the transaction architecture.

For now, prioritize making the complete transaction flow functional and testable rather than adding unnecessary marketplace features.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://bezzarre.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/c0e5622f-307c-54cb-bb09-8056468dfe83).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
