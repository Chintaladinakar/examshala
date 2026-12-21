import { Router } from 'express';
import {
  signupController,
  signinController,
  resetPasswordController,
  forgotPasswordController,
  resetPasswordWithTokenController,
  refreshTokenController,
  logoutController,
  logoutAllController,
  requestSignupOTPController,
  verifySignupOTPController,
  requestPasswordResetOTPController,
  verifyPasswordResetOTPController
} from '../controllers/auth.controller';
import { authIpRateLimiter, authRateLimiter, otpRequestRateLimiter } from '../middleware/rateLimit.middleware';
import { protect } from '../middleware/auth.middleware';

const router = Router();

// Two limiters on the credential endpoints: a per-account counter that stops a
// single account being brute-forced, and a looser per-address ceiling that
// stops one network working through many accounts. Both count failures only.
router.post('/signup', authIpRateLimiter, authRateLimiter, signupController);
router.post('/signin', authIpRateLimiter, authRateLimiter, signinController);
router.post('/reset-password', authIpRateLimiter, authRateLimiter, resetPasswordController);
router.post('/forgot-password', authIpRateLimiter, authRateLimiter, forgotPasswordController);
router.post('/reset-password-with-token', authIpRateLimiter, authRateLimiter, resetPasswordWithTokenController);
router.post('/refresh', authRateLimiter, refreshTokenController);
router.post('/logout', logoutController);
router.post('/logout-all', protect, logoutAllController);

// OTP routes
router.post('/request-signup-otp', otpRequestRateLimiter, requestSignupOTPController);
router.post('/verify-signup-otp', authRateLimiter, verifySignupOTPController);
router.post('/request-password-reset-otp', otpRequestRateLimiter, requestPasswordResetOTPController);
router.post('/verify-password-reset-otp', authRateLimiter, verifyPasswordResetOTPController);

export default router;
