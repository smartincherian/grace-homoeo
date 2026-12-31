import { useEffect, type ReactNode } from "react";
import { Box, Typography } from "@mui/material";
import { BrandColors } from "../../components/BrandScope";
import ClinicMark from "../../components/ClinicMark";
import SiteFooter from "../../components/SiteFooter";
import { CARD_SX, TOKENS } from "../../theme/theme";

export interface PublicClinic {
  name: string;
  logoDataUrl: string;
  primaryColor: string;
  address?: string;
}

/** Frame of the pages patients see: the clinic's own name, logo and colour. */
export default function PublicShell({
  clinic,
  children,
}: {
  clinic?: PublicClinic;
  children: ReactNode;
}) {
  const title = clinic
    ? `Book an appointment · ${clinic.name}`
    : "Book an appointment";
  useEffect(() => {
    document.title = title;
    return () => {
      document.title = "Grace Medica";
    };
  }, [title]);
  return (
    <BrandColors color={clinic?.primaryColor || undefined}>
      <Box
        sx={{
          minHeight: "100dvh",
          bgcolor: "background.default",
          display: "flex",
          flexDirection: "column",
          px: 2,
          pt: "calc(20px + env(safe-area-inset-top))",
          pb: "calc(12px + env(safe-area-inset-bottom))",
        }}
      >
        <Box sx={{ width: "100%", maxWidth: 560, mx: "auto", flex: 1 }}>
          {clinic && (
            <Box
              component="header"
              sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2.5 }}
            >
              <ClinicMark
                branding={clinic}
                name={clinic.name}
                size={52}
                decorative
              />
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  sx={{
                    fontWeight: 800,
                    fontSize: 20,
                    lineHeight: 1.2,
                    color: TOKENS.ink,
                    overflowWrap: "anywhere",
                  }}
                >
                  {clinic.name}
                </Typography>
                {clinic.address && (
                  <Typography sx={{ fontSize: 13, color: TOKENS.muted }}>
                    {clinic.address}
                  </Typography>
                )}
              </Box>
            </Box>
          )}
          <Box component="main" sx={{ ...CARD_SX, p: { xs: 2, sm: 3 } }}>
            {children}
          </Box>
        </Box>
        <SiteFooter />
      </Box>
    </BrandColors>
  );
}
