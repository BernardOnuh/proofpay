#!/bin/bash
# Deploy ProofPay to QIE Mainnet (chain 1990) and point the web app at it.
# Run it yourself in Terminal:   bash ~/proofpay/deploy-mainnet.sh
# The private key is read without being shown, used only for this run, and never written to disk.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
QUSDC=0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5

export HARDHAT_DISABLE_TELEMETRY_PROMPT=true
cd "$ROOT/contracts"
[ -d node_modules ] || npm install
npx hardhat compile --quiet

echo
echo "ProofPay -> QIE Mainnet (chain 1990)"
read -rsp "Paste the deployer wallet's private key (hidden), then press Enter: " KEY
echo
[[ "$KEY" == 0x* ]] || KEY="0x$KEY"
if [[ ! "$KEY" =~ ^0x[0-9a-fA-F]{64}$ ]]; then echo "That doesn't look like a private key (64 hex characters)."; exit 1; fi

DEPLOYER_PRIVATE_KEY="$KEY" ACCEPTED_TOKENS="$QUSDC" npx hardhat run scripts/deploy.ts --network qie
unset KEY

OUT="$ROOT/contracts/deployments/qie.json"
ADDR=$(node -p "require('$OUT').address")
BLOCK=$(node -p "require('$OUT').blockNumber")
TX=$(node -p "require('$OUT').txHash")

# Point the web app at the new contract; keep DATABASE_URL and other extra settings if present.
ENV="$ROOT/web/.env.local"
EXTRA=""
[ -f "$ENV" ] && EXTRA=$(grep -vE '^NEXT_PUBLIC_(NETWORK|PROOFPAY_ADDRESS|DEPLOY_BLOCK|STABLE_TOKEN|RPC_URL|DEV_ACCOUNTS)=' "$ENV" || true)
{
  echo "NEXT_PUBLIC_NETWORK=mainnet"
  echo "NEXT_PUBLIC_PROOFPAY_ADDRESS=$ADDR"
  echo "NEXT_PUBLIC_DEPLOY_BLOCK=$BLOCK"
  echo "NEXT_PUBLIC_STABLE_TOKEN=$QUSDC:QUSDC:6"
  [ -n "$EXTRA" ] && echo "$EXTRA"
} > "$ENV"

echo
echo "Done."
echo "  Contract  $ADDR"
echo "  Explorer  https://mainnet.qie.digital/address/$ADDR"
echo "  Tx        https://mainnet.qie.digital/tx/$TX"
echo "  Block     $BLOCK"
echo "web/.env.local now points at it. Use the same values in Vercel."
