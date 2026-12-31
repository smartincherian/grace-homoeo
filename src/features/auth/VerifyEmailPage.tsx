import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import { Box, Button, Card, CardContent, Typography } from "@mui/material";
import { useQueryClient } from "@tanstack/react-query";
import { auth } from "../../lib/firebase";
import { passwordLinkError, sendPasswordLink } from "../../lib/passwordLink";
import { useAuth } from "./useAuth";
import { useToast } from "../../components/useToast";
import ProductMark from "../../components/ProductMark";
import { CARD_SX, TOKENS } from "../../theme/theme";

/**
 * For a password account whose email isn't confirmed. A plain verification link
 * would also approve a password someone else chose, so the emailed link sets a
 * new password instead; that confirms the email too.
 */
export default function VerifyEmailPage() {
  const { user, loading } = useAuth();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;

  const send = async () => {
    setBusy(true);
    try {
      await sendPasswordLink(user.email ?? "");
      setSent(true);
      showToast(`Email sent to ${user.email}.`, "success");
    } catch (err) {
      showToast(passwordLinkError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  // Choosing the new password ends this session, so signing in is always next.
  const toLogin = async () => {
    await signOut(auth);
    queryClient.removeQueries({ queryKey: ["access"] });
    navigate("/login", { replace: true });
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        p: 2,
        bgcolor: "background.default",
        backgroundImage: `radial-gradient(60% 50% at 50% 0%, ${TOKENS.blue100} 0%, transparent 70%)`,
      }}
    >
      <Card
        sx={{ ...CARD_SX, width: "100%", maxWidth: 400, borderRadius: "24px" }}
      >
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 3 }}>
            <ProductMark size={40} />
            <Box>
              <Typography sx={{ fontWeight: 800, fontSize: 18 }}>
                Grace Medica
              </Typography>
              <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
                Clinic Manager
              </Typography>
            </Box>
          </Box>
          <Typography variant="h1" sx={{ fontSize: 22, mb: 1 }}>
            Confirm your email
          </Typography>
          <Typography sx={{ color: "text.secondary", mb: 0.5 }}>
            {sent
              ? "Open the link we sent, choose a password, then sign in with it:"
              : "To keep clinic data safe, choose your password from a link we email to"}
          </Typography>
          <Typography sx={{ fontWeight: 700, mb: 3, wordBreak: "break-all" }}>
            {user.email}
          </Typography>
          <Button
            variant={sent ? "outlined" : "contained"}
            fullWidth
            size="large"
            disabled={busy}
            onClick={() => void send()}
            sx={{ mb: 1.5 }}
          >
            {sent ? "Send it again" : "Email me the link"}
          </Button>
          <Button
            variant={sent ? "contained" : "text"}
            fullWidth
            size="large"
            disabled={busy}
            onClick={() => void toLogin()}
          >
            {sent ? "Go to sign in" : "Use a different account"}
          </Button>
        </CardContent>
      </Card>
    </Box>
  );
}
