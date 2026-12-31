import { useState } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "../../components/useToast";
import { TOKENS } from "../../theme/theme";
import {
  acceptInvite,
  declineInvite,
  listMyInvites,
  type Invite,
} from "./invitesRepo";

interface Props {
  email: string;
  /** After joining: the caller re-reads access and moves on. */
  onJoined: () => Promise<void>;
}

/** Invitations waiting for the signed-in person; nothing when there are none. */
export default function InviteList({ email, onJoined }: Props) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const key = ["invites", email];
  const { data, isError, refetch } = useQuery({
    queryKey: key,
    queryFn: () => listMyInvites(email),
  });

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch {
      showToast(
        "Couldn't do that. The invitation may have been withdrawn.",
        "error",
      );
    } finally {
      setBusy(false);
      void qc.invalidateQueries({ queryKey: key });
    }
  };
  const accept = (i: Invite) =>
    act(async () => {
      await acceptInvite(i, email);
      await onJoined();
    });

  if (isError)
    return (
      <Box sx={{ mb: 3 }}>
        <Typography sx={{ fontSize: 14 }}>
          Couldn't check for invitations.
        </Typography>
        <Button size="small" onClick={() => void refetch()}>
          Retry
        </Button>
      </Box>
    );
  return data?.map((i) => (
    <Box
      key={i.id}
      sx={{ p: 2, mb: 3, borderRadius: "16px", bgcolor: TOKENS.blue50 }}
    >
      <Typography sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>
        Join {i.clinicName}?
      </Typography>
      <Typography
        sx={{
          fontSize: 13,
          color: "text.secondary",
          mb: 1.5,
          overflowWrap: "anywhere",
        }}
      >
        Invited by {i.invitedBy}. Join only if you know them: everyone in the
        clinic can see what you enter there.
      </Typography>
      <Stack direction="row" spacing={1}>
        <Button
          variant="contained"
          disabled={busy}
          onClick={() => void accept(i)}
        >
          Join
        </Button>
        <Button
          disabled={busy}
          onClick={() => void act(() => declineInvite(i))}
        >
          Decline
        </Button>
      </Stack>
    </Box>
  ));
}
