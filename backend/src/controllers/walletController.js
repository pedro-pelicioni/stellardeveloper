/**
 * Wallet controller: the fee-sponsorship relay the browser kit submits deploys
 * through, plus wallet status and the demo withdraw flow.
 */
import { PasskeyWalletService } from '../services/passkeyWallet.service.js';
import { UserModel } from '../models/user.js';

export const WalletController = {
  /**
   * POST /api/wallets/relay — PUBLIC. The SmartAccountKit relayer posts here to
   * get deploys/transactions fee-sponsored. Accepts { xdr } (signed tx, gets
   * fee-bumped) or { func, auth } (Soroban host fn, Channels only).
   */
  async relay(req, res, next) {
    try {
      const { xdr, func, auth } = req.body;
      let result;
      if (xdr) {
        result = await PasskeyWalletService.sendTransaction(xdr);
      } else if (func) {
        result = await PasskeyWalletService.sendSorobanTransaction(func, auth || []);
      } else {
        return res.status(400).json({ success: false, error: 'Provide { xdr } or { func, auth }.' });
      }
      res.json({ success: true, hash: result.hash, status: result.status, sponsored: result.sponsored });
    } catch (err) {
      next(err);
    }
  },

  /** GET /api/wallets/status — the authenticated user's wallet + balances. */
  async status(req, res, next) {
    try {
      const user = await UserModel.findById(req.user.userId);
      if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
      const data = await PasskeyWalletService.getWalletStatus(user.stellarContractId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },

  /**
   * POST /api/wallets/withdraw/propose — build the unsigned SAC transfer.
   * The client signs the auth entry with the passkey, then calls /submit.
   */
  async withdrawPropose(req, res, next) {
    try {
      const user = await UserModel.findById(req.user.userId);
      if (!user?.stellarContractId) return res.status(404).json({ success: false, error: 'No wallet.' });
      const { destination, amount } = req.body;
      const built = await PasskeyWalletService.buildWithdrawalTx(user.stellarContractId, destination, amount);
      res.json({ success: true, data: { xdr: built.xdr, networkPassphrase: built.networkPassphrase } });
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    }
  },

  /** POST /api/wallets/withdraw/submit — submit the passkey-signed withdrawal. */
  async withdrawSubmit(req, res, next) {
    try {
      const { xdr } = req.body;
      if (!xdr) return res.status(400).json({ success: false, error: 'Signed xdr required.' });
      const result = await PasskeyWalletService.submitWithdrawalTx(xdr);
      res.json({ success: true, data: result });
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    }
  },
};
