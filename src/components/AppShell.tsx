import { Suspense, useState, type MouseEvent, type ReactNode } from "react";
import {
  Box,
  BottomNavigation,
  BottomNavigationAction,
  ButtonBase,
  IconButton,
  Menu,
  MenuItem,
  ListItemText as MenuItemText,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import PeopleIcon from "@mui/icons-material/PeopleOutline";
import EventIcon from "@mui/icons-material/EventOutlined";
import Inventory2Icon from "@mui/icons-material/Inventory2Outlined";
import PaidIcon from "@mui/icons-material/CreditCardOutlined";
import BadgeIcon from "@mui/icons-material/BadgeOutlined";
import CalculateIcon from "@mui/icons-material/CalculateOutlined";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import ArrowBackIcon from "@mui/icons-material/ArrowBackIosNew";
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { signOut } from "firebase/auth";
import { useQueryClient } from "@tanstack/react-query";
import { auth } from "../lib/firebase";
import { useAuth } from "../features/auth/useAuth";
import { useMembership } from "../features/auth/AuthGuard";
import SetPasswordDialog, {
  hasPassword,
} from "../features/auth/SetPasswordDialog";
import { setActiveClinic } from "../lib/clinic";
import { PageChromeProvider, usePageTitle } from "./PageChrome";
import BottomDock from "./BottomDock";
import PageFallback from "./PageFallback";
import BrandScope from "./BrandScope";
import TrialBanner from "./TrialBanner";
import ClinicMark from "./ClinicMark";
import ProductMark from "./ProductMark";
import { DEFAULT_BRANDING, displayNameOf } from "../lib/branding";
import { useBranding } from "../lib/useBranding";
import { LINE, TOKENS, initials } from "../theme/theme";
import { canManageClinic, isSuperadmin } from "../lib/access";
import { useClinic } from "../lib/clinicQueries";

const NAV = [
  { to: "patients", label: "Patients", icon: <PeopleIcon /> },
  { to: "bookings", label: "Bookings", icon: <EventIcon /> },
  { to: "inventory", label: "Inventory", icon: <Inventory2Icon /> },
  { to: "calculator", label: "Calculator", icon: <CalculateIcon /> },
  { to: "funds", label: "Funds", icon: <PaidIcon /> },
];
const STAFF_NAV = { to: "staff", label: "Staff", icon: <BadgeIcon /> };
const SIDEBAR_WIDTH = 264;
/** A link in the navy sidebar. */
const SIDE_LINK_SX = {
  display: "flex",
  alignItems: "center",
  gap: 1.5,
  px: 1.75,
  py: 1.5,
  borderRadius: "12px",
  fontSize: 15,
  textDecoration: "none",
  transition: "background-color .15s, color .15s",
  "& svg": { fontSize: 20 },
  "&:focus-visible": { outline: `2px solid ${TOKENS.white}`, outlineOffset: 2 },
} as const;
/** Six owner items must fit a 360px phone: drop MUI's 80px min width. */
const BOTTOM_ACTION_SX = {
  minWidth: 0,
  px: 0.5,
  flex: 1,
  "& .MuiBottomNavigationAction-label, & .MuiBottomNavigationAction-label.Mui-selected":
    { fontSize: 11 },
};

function ShellInner({
  children,
  clinicId,
}: {
  children?: ReactNode;
  clinicId: string | undefined;
}) {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));
  const { pathname } = useLocation();
  // Undefined outside a clinic (the superadmin's /admin page): no clinic nav there.
  const { clinicSlug } = useParams();
  const sectionHref = (section: string) => `/${clinicSlug}/${section}`;
  const membership = useMembership();
  const navItems = [
    ...NAV,
    ...(canManageClinic(membership, clinicSlug) ? [STAFF_NAV] : []),
  ];
  const section = pathname.split("/")[2];
  const current = navItems.find((n) => n.to === section)?.to ?? "patients";
  const isRoot =
    !clinicSlug || navItems.some((n) => sectionHref(n.to) === pathname);
  const clinicName = useClinic(clinicId).data?.name;
  const branding = useBranding(clinicId).data;
  const shownName = clinicId
    ? displayNameOf(branding, clinicName)
    : "Grace Medica";
  const mark = (size: number, decorative = false) =>
    clinicId ? (
      <ClinicMark
        branding={branding ?? DEFAULT_BRANDING}
        name={shownName}
        size={size}
        decorative={decorative}
      />
    ) : (
      <ProductMark size={size} />
    );
  // The verse is a clinic setting (off unless turned on); none outside a clinic.
  const showScripture =
    !!clinicId && (branding ?? DEFAULT_BRANDING).showScripture;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const superadmin = isSuperadmin(user?.email);
  const homeHref = superadmin
    ? "/admin"
    : clinicSlug
      ? sectionHref("patients")
      : "/";
  const pageTitle = usePageTitle();
  const userName = user?.displayName || user?.email?.split("@")[0] || "Account";

  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const openMenu = (e: MouseEvent<HTMLElement>) => setAnchorEl(e.currentTarget);
  const closeMenu = () => setAnchorEl(null);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const handleSignOut = async () => {
    closeMenu();
    await signOut(auth);
    queryClient.clear();
    setActiveClinic(null);
    navigate("/login", { replace: true });
  };

  const roleLabel = superadmin
    ? "Superadmin"
    : canManageClinic(membership, clinicSlug)
      ? "Owner"
      : "Member";
  const avatar = (onNavy = false) => (
    <Box
      sx={{
        width: onNavy ? 36 : 32,
        height: onNavy ? 36 : 32,
        flex: "none",
        borderRadius: "50%",
        bgcolor: onNavy ? TOKENS.navy3 : TOKENS.blue100,
        color: onNavy ? TOKENS.white : TOKENS.blue700,
        display: "grid",
        placeItems: "center",
        fontWeight: 700,
        fontSize: 13,
      }}
    >
      {initials(userName)}
    </Box>
  );

  const accountMenu = (
    <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={closeMenu}>
      {user?.email && (
        <MenuItem disabled>
          <MenuItemText primary={user.email} />
        </MenuItem>
      )}
      {superadmin && (
        <MenuItem
          onClick={() => {
            closeMenu();
            navigate("/admin");
          }}
        >
          Admin
        </MenuItem>
      )}
      {canManageClinic(membership, clinicSlug) && (
        <MenuItem
          onClick={() => {
            closeMenu();
            navigate(sectionHref("people"));
          }}
        >
          People
        </MenuItem>
      )}
      {canManageClinic(membership, clinicSlug) && (
        <MenuItem
          onClick={() => {
            closeMenu();
            navigate(sectionHref("settings"));
          }}
        >
          Settings
        </MenuItem>
      )}
      {user && !hasPassword(user) && (
        <MenuItem
          onClick={() => {
            closeMenu();
            setPasswordOpen(true);
          }}
        >
          Set password
        </MenuItem>
      )}
      <MenuItem onClick={handleSignOut}>Sign out</MenuItem>
    </Menu>
  );
  // Mounted only while open, so the shell itself never needs the toast context.
  const passwordDialog = user && passwordOpen && (
    <SetPasswordDialog
      open
      user={user}
      onClose={() => setPasswordOpen(false)}
    />
  );

  if (isDesktop) {
    return (
      <Box
        sx={{
          display: "flex",
          minHeight: "100vh",
          bgcolor: "background.default",
        }}
      >
        <Box
          component="aside"
          sx={{
            width: SIDEBAR_WIDTH,
            flex: "none",
            position: "sticky",
            top: 0,
            height: "100vh",
            overflowY: "auto",
            bgcolor: TOKENS.navy,
            color: TOKENS.navyText,
            px: 2.25,
            py: 3.5,
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <Box
            component={Link}
            to={homeHref}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              px: 1,
              textDecoration: "none",
              minWidth: 0,
            }}
          >
            {mark(42, true)}
            <Box sx={{ minWidth: 0 }}>
              <Typography
                noWrap
                sx={{ fontSize: 16, fontWeight: 700, color: TOKENS.white }}
              >
                {shownName}
              </Typography>
              {clinicId && (
                <Typography
                  noWrap
                  sx={{ fontSize: 12, color: TOKENS.navyMuted }}
                >
                  Grace Medica
                </Typography>
              )}
            </Box>
          </Box>
          {clinicSlug && (
            <Box
              component="nav"
              sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}
            >
              {navItems.map((n) => {
                const active = current === n.to;
                return (
                  <Box
                    key={n.to}
                    component={Link}
                    to={sectionHref(n.to)}
                    aria-current={active ? "page" : undefined}
                    sx={{
                      ...SIDE_LINK_SX,
                      fontWeight: active ? 600 : 500,
                      color: active ? TOKENS.white : TOKENS.navyText,
                      bgcolor: active ? TOKENS.blue : "transparent",
                      "&:hover": {
                        bgcolor: active ? TOKENS.blue : TOKENS.navy2,
                        color: TOKENS.white,
                      },
                    }}
                  >
                    {n.icon}
                    {n.label}
                  </Box>
                );
              })}
            </Box>
          )}
          <Box
            sx={{
              mt: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 0.5,
            }}
          >
            {canManageClinic(membership, clinicSlug) && (
              <Box
                component={Link}
                to={sectionHref("settings")}
                aria-current={section === "settings" ? "page" : undefined}
                sx={{
                  ...SIDE_LINK_SX,
                  py: 1.25,
                  fontSize: 14,
                  color:
                    section === "settings" ? TOKENS.white : TOKENS.navyText,
                  bgcolor:
                    section === "settings" ? TOKENS.navy2 : "transparent",
                  "&:hover": { bgcolor: TOKENS.navy2, color: TOKENS.white },
                }}
              >
                <SettingsIcon />
                Settings
              </Box>
            )}
            <ButtonBase
              aria-label="account"
              onClick={openMenu}
              sx={{
                mt: 1,
                justifyContent: "flex-start",
                textAlign: "left",
                gap: 1.5,
                p: 1.75,
                borderRadius: "14px",
                bgcolor: TOKENS.navy2,
                color: TOKENS.white,
                "&:hover": { bgcolor: TOKENS.navy3 },
                "&:focus-visible": {
                  outline: `2px solid ${TOKENS.white}`,
                  outlineOffset: 2,
                },
              }}
            >
              {avatar(true)}
              <Box
                sx={{ minWidth: 0, display: "flex", flexDirection: "column" }}
              >
                <Box
                  component="span"
                  sx={{
                    fontSize: 14,
                    fontWeight: 600,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {userName}
                </Box>
                <Box
                  component="span"
                  sx={{ fontSize: 12, color: TOKENS.navyMuted }}
                >
                  {roleLabel}
                </Box>
              </Box>
            </ButtonBase>
          </Box>
          {accountMenu}
          {passwordDialog}
        </Box>

        <Box
          component="main"
          sx={{
            flex: 1,
            minWidth: 0,
            px: { md: 4, lg: 5.5 },
            pt: 4,
            pb: 1.5,
            display: "flex",
            flexDirection: "column",
            minHeight: "100vh",
          }}
        >
          {!isRoot && (
            <ButtonBase
              aria-label="back"
              onClick={() => navigate(-1)}
              sx={{
                alignSelf: "flex-start",
                gap: 0.75,
                mb: 2.5,
                py: 0.5,
                pr: 1,
                borderRadius: "8px",
                fontSize: 14,
                fontWeight: 700,
                color: TOKENS.ink2,
                "&:hover": { color: TOKENS.ink },
                "&:focus-visible": {
                  outline: `2px solid ${TOKENS.blue}`,
                  outlineOffset: 2,
                },
              }}
            >
              <ArrowBackIcon sx={{ fontSize: 14 }} />
              Back
            </ButtonBase>
          )}
          <Box sx={{ flex: 1 }}>
            {clinicId && <TrialBanner clinicId={clinicId} />}
            {children ?? (
              <Suspense fallback={<PageFallback />}>
                <Outlet />
              </Suspense>
            )}
          </Box>
          <BottomDock showScripture={showScripture} />
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default" }}>
      <Box
        component="header"
        sx={{
          position: "sticky",
          top: 0,
          zIndex: (t) => t.zIndex.appBar,
          height: 60,
          display: "flex",
          alignItems: "center",
          gap: 1,
          px: 1.5,
          bgcolor: TOKENS.white,
          borderBottom: LINE,
        }}
      >
        {isRoot ? (
          mark(32, true)
        ) : (
          <IconButton
            aria-label="back"
            onClick={() => navigate(-1)}
            sx={{
              width: 38,
              height: 38,
              borderRadius: "12px",
              bgcolor: TOKENS.blue50,
              color: TOKENS.blue700,
              "&:hover": { bgcolor: TOKENS.blue100 },
            }}
          >
            <ArrowBackIcon sx={{ fontSize: 16 }} />
          </IconButton>
        )}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            component="div"
            noWrap
            sx={{ fontWeight: 800, fontSize: 17 }}
          >
            {isRoot ? shownName : pageTitle || shownName}
          </Typography>
        </Box>
        <IconButton aria-label="account" onClick={openMenu} sx={{ p: 0.5 }}>
          {avatar()}
        </IconButton>
        {accountMenu}
        {passwordDialog}
      </Box>

      <Box
        component="main"
        sx={{
          px: 2,
          pt: 2.5,
          pb: "calc(80px + env(safe-area-inset-bottom))",
          display: "flex",
          flexDirection: "column",
          minHeight: "calc(100vh - 60px)",
        }}
      >
        <Box sx={{ flex: 1 }}>
          {clinicId && <TrialBanner clinicId={clinicId} />}
          {children ?? (
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          )}
        </Box>
        <BottomDock showScripture={showScripture} />
      </Box>

      {clinicSlug && (
        <BottomNavigation
          value={current}
          showLabels
          sx={{
            position: "fixed",
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: (t) => t.zIndex.appBar,
            pb: "env(safe-area-inset-bottom)",
            boxSizing: "content-box",
          }}
        >
          {navItems.map((n) => (
            <BottomNavigationAction
              key={n.to}
              component={Link}
              to={sectionHref(n.to)}
              value={n.to}
              label={n.label}
              icon={n.icon}
              sx={BOTTOM_ACTION_SX}
            />
          ))}
        </BottomNavigation>
      )}
    </Box>
  );
}

export default function AppShell({ children }: { children?: ReactNode }) {
  const { clinicSlug } = useParams();
  const membership = useMembership();
  // A member's read of another clinic would be denied; skip it.
  const canReadClinic =
    !!membership &&
    (membership.superadmin || membership.clinicId === clinicSlug);
  const clinicId = canReadClinic ? clinicSlug : undefined;
  return (
    <BrandScope clinicId={clinicId}>
      <PageChromeProvider>
        <ShellInner clinicId={clinicId}>{children}</ShellInner>
      </PageChromeProvider>
    </BrandScope>
  );
}
