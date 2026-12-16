import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, Loader2, Plug, ShieldAlert, Unplug } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/auth-context";
import { api, ApiError } from "@/lib/api/client";
import { formatRelativeTime } from "@/lib/format";
import type { Workspace } from "@/types";

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError || error instanceof Error ? error.message : fallback;
}

export function JiraConnectPanel({ workspace }: { workspace: Workspace }) {
  const { user, getIdToken } = useAuth();
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<string | null>(null);

  const status = useQuery({
    queryKey: ["jira-status", workspace.id],
    queryFn: () => api.jiraStatus(workspace.id, { getIdToken }),
    enabled: Boolean(user),
    retry: false,
  });

  const connect = useMutation({
    mutationFn: () => api.jiraConnect(workspace.id, { getIdToken }),
    onSuccess: (url) => {
      // Hand the browser to Atlassian for consent.
      window.location.assign(url);
    },
    onError: (error) => {
      setFeedback(errorMessage(error, "Jira could not be connected."));
    },
  });

  const disconnect = useMutation({
    mutationFn: () => api.jiraDisconnect(workspace.id, { getIdToken }),
    onSuccess: async () => {
      setFeedback("Jira was disconnected from this workspace.");
      await queryClient.invalidateQueries({ queryKey: ["jira-status", workspace.id] });
    },
    onError: (error) => {
      setFeedback(errorMessage(error, "Jira could not be disconnected."));
    },
  });

  const data = status.data;
  const connectedAt = data?.connectedAt ? Date.parse(data.connectedAt) : null;
  const busy = connect.isPending || disconnect.isPending;

  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface p-5">
      <div className="flex items-start gap-3">
        <Plug className="mt-0.5 size-5 shrink-0 text-ink" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
            Jira
            {data?.connected ? (
              <Badge tone="positive">
                <CheckCircle2 className="size-3" />
                Connected
              </Badge>
            ) : null}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Optional business context. When connected, relevant Jira tickets referenced by past
            GitHub fixes are shared with the investigation.
          </p>
        </div>
      </div>

      {feedback ? <Alert tone={connect.isError || disconnect.isError ? "error" : "success"}>{feedback}</Alert> : null}

      {status.isPending ? (
        <p className="flex items-center gap-2 text-xs text-ink-faint">
          <Loader2 className="size-3 animate-spin" />
          Checking the Jira connection...
        </p>
      ) : null}

      {status.isError ? (
        <Alert tone="error" title="Jira status could not be read">
          {errorMessage(status.error, "The API could not load the Jira status.")}
        </Alert>
      ) : null}

      {data && !data.configured ? (
        <Alert tone="warning" title="Jira OAuth is not configured">
          Set <code>JIRA_CLIENT_ID</code>, <code>JIRA_CLIENT_SECRET</code> and{" "}
          <code>CODEWARDEN_TOKEN_ENCRYPTION_KEY</code> on the backend to enable Jira.
        </Alert>
      ) : null}

      {data?.connected ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-4 py-3">
          <div className="min-w-0">
            <a
              href={data.siteUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
            >
              {data.siteUrl}
              <ExternalLink className="size-3" />
            </a>
            {connectedAt ? (
              <p className="mt-0.5 text-xs text-ink-faint">
                Connected {formatRelativeTime(connectedAt)}
              </p>
            ) : null}
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => {
              if (window.confirm("Disconnect Jira from this workspace? Investigations will continue without Jira context.")) {
                setFeedback(null);
                disconnect.mutate();
              }
            }}
          >
            {disconnect.isPending ? <Loader2 className="size-4 animate-spin" /> : <Unplug className="size-4" />}
            Disconnect
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-xs text-ink-faint">
            <ShieldAlert className="size-3" />
            Jira is optional. Investigations work without it.
          </p>
          <Button
            disabled={busy || !data?.configured}
            onClick={() => {
              setFeedback(null);
              connect.mutate();
            }}
          >
            {connect.isPending ? <Loader2 className="size-4 animate-spin" /> : <Plug className="size-4" />}
            Connect Jira
          </Button>
        </div>
      )}
    </div>
  );
}
