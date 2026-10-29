import { Box, Typography } from "@mui/material";
import PartnerBadge from "graceissufficient-badge";
import { TOKENS } from "../theme/theme";

/** Copyright on the left, partner badge on the right, under the scripture card. */
export default function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <Typography
      component="footer"
      sx={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: { xs: "center", sm: "space-between" },
        alignItems: "center",
        columnGap: 2,
        rowGap: 0.5,
        pt: 0.75,
        fontSize: 11.5,
        lineHeight: 1.5,
        color: TOKENS.faint,
      }}
    >
      <span>© {year} All rights reserved.</span>
      {/* The badge's chip is white; outline it so it shows on the light ground. */}
      <Box component="span" sx={{ "& a": { border: `1px solid ${TOKENS.line}` } }}>
        <PartnerBadge />
      </Box>
    </Typography>
  );
}
