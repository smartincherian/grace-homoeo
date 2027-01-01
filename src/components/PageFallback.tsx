import { Box, CircularProgress } from "@mui/material";

/** Suspense fallback while a lazily loaded page's code arrives. */
export default function PageFallback() {
  return (
    <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
      <CircularProgress size={28} aria-label="Loading" />
    </Box>
  );
}
