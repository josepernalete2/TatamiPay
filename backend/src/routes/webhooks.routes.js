import { Router } from 'express';
import { recibirEmailBancoWebhook } from '../controllers/webhooks.controller.js';
import { resolveDojoBySlug } from '../middlewares/dojo.middleware.js';

const router = Router();

// POST /api/webhooks/email-banco/:slugDojo
router.post('/email-banco/:slugDojo', resolveDojoBySlug, recibirEmailBancoWebhook);

export default router;
