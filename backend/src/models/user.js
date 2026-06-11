/**
 * Thin data-access wrapper over the Prisma User model. Keeping queries here (not
 * in controllers) makes it easy to swap the persistence layer later.
 */
import prisma from '../config/prisma.js';

const G_ADDRESS = /^G[A-Z0-9]{55}$/;
const C_ADDRESS = /^C[A-Z0-9]{55}$/;

export const UserModel = {
  findByEmail(email) {
    return prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  },

  findById(id) {
    return prisma.user.findUnique({ where: { id } });
  },

  findByCredentialId(passkeyCredentialId) {
    return prisma.user.findUnique({ where: { passkeyCredentialId } });
  },

  /**
   * Create a verified user with their freshly-deployed smart wallet + passkey.
   * publicKey is the raw 65-byte secp256r1 key (stored to verify login assertions).
   */
  create({ email, stellarContractId, passkeyCredentialId, passkeyPublicKey, passkeyEcosystem }) {
    if (!C_ADDRESS.test(stellarContractId)) {
      throw new Error('stellarContractId must be a contract address (C...)');
    }
    return prisma.user.create({
      data: {
        email: email.toLowerCase(),
        emailVerified: true,
        stellarContractId,
        passkeyCredentialId,
        passkeyPublicKey,
        passkeyEcosystem: passkeyEcosystem || null,
        lastLogin: new Date(),
      },
    });
  },

  touchLogin(id, newCounter) {
    return prisma.user.update({
      where: { id },
      data: { lastLogin: new Date(), ...(typeof newCounter === 'number' ? { passkeyCounter: newCounter } : {}) },
    });
  },
};

export { G_ADDRESS, C_ADDRESS };
