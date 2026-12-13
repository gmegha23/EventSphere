import type { Request, Response } from "express";
import type { AuthService } from "../services/authService.ts";
import { customerRegisterSchema, forgotPasswordSchema, loginSchema, organizerRegisterSchema, resetPasswordSchema } from "../validators/authValidators.ts";
import { HttpError } from "../utils/httpError.ts";

const refreshCookie = "eventsphere_refresh";
const csrfCookie = "eventsphere_csrf";
const cookieBase = () => ({ secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/api/auth" });
const refreshMaxAge = () => Number(process.env.REFRESH_TOKEN_DAYS ?? 30) * 24 * 60 * 60 * 1000;
export function sendSession(res: Response, session: Awaited<ReturnType<AuthService["login"]>>, status = 200) {
  res.cookie(refreshCookie, session.refreshToken, { ...cookieBase(), httpOnly: true, maxAge: refreshMaxAge() });
  res.cookie(csrfCookie, session.csrfToken, { ...cookieBase(), path: "/", httpOnly: false, maxAge: refreshMaxAge() });
  res.status(status).json({ user: session.user, accessToken: session.accessToken, csrfToken: session.csrfToken });
}

export function createAuthController(service: AuthService) {
  return {
    register: async (req: Request, res: Response) => sendSession(res, await service.registerCustomer(customerRegisterSchema.parse(req.body)), 201),
    registerOrganizer: async (req: Request, res: Response) => sendSession(res, await service.registerOrganizer(organizerRegisterSchema.parse(req.body)), 201),
    login: async (req: Request, res: Response) => sendSession(res, await service.login(loginSchema.parse(req.body))),
    refresh: async (req: Request, res: Response) => sendSession(res, await service.refresh(req.cookies?.[refreshCookie])),
    logout: async (req: Request, res: Response) => {
      await service.logout(req.cookies?.[refreshCookie]);
      res.clearCookie(refreshCookie, { ...cookieBase(), httpOnly: true });
      res.clearCookie(csrfCookie, { ...cookieBase(), path: "/", httpOnly: false });
      res.sendStatus(204);
    },
    me: async (req: Request, res: Response) => {
      if (!req.authUser) throw new HttpError(401, "Authentication required");
      res.json({ user: await service.me(req.authUser.id) });
    },
    forgotPassword: async (req: Request, res: Response) => {
      const { email } = forgotPasswordSchema.parse(req.body);
      await service.requestPasswordReset(email);
      res.json({ message: "If the account exists, a reset email will be sent." });
    },
    resetPassword: async (req: Request, res: Response) => {
      const input = resetPasswordSchema.parse(req.body);
      await service.resetPassword(input.token, input.password);
      res.json({ message: "Password reset successfully. Please sign in again." });
    },
  };
}
