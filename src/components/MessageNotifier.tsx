// Tells the person when a new message arrives. It renders nothing: it only watches the conversation list
// that the sidebar already refreshes every 20 seconds (same query key, so there is no extra request).
//   - Looking at the Messages page: a floating card in the corner (not for the conversation that is open, it shows right there).
//   - Anywhere else, or the tab in the background: a browser notification, when the person allowed them.
import { useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import { getConversations } from "../api/messages";
import { useAuth } from "../app/AuthContext";
import { showBrowserNotification } from "../lib/browserNotifications";
import { getOpenConversation } from "../lib/openConversation";
import { useAnnounceNew } from "../lib/useAnnounceNew";
import { useFloatingAlerts } from "./FloatingAlerts";

const PREVIEW_LENGTH = 120;

export function MessageNotifier() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const floatingAlerts = useFloatingAlerts();
  const pathReference = useRef(location.pathname);
  useEffect(() => {
    pathReference.current = location.pathname;
  }, [location.pathname]);

  const conversationsQuery = useQuery({
    queryKey: ["conversations"],
    queryFn: () => getConversations(session!.accessToken),
    enabled: Boolean(session) && !session!.mustChangePassword && !session!.mustSubmitGovernmentId,
  });
  const unread = useMemo(() => {
    const rows = Array.isArray(conversationsQuery.data) ? conversationsQuery.data : [];
    return rows.filter((conversation) => conversation.unread_count > 0);
  }, [conversationsQuery.data]);

  // One alert per new last message of a conversation (the time of that message is part of the key).
  useAnnounceNew(
    unread,
    conversationsQuery.isSuccess,
    (conversation) => `${conversation.person.emp_id ?? conversation.person.full_name}|${conversation.last_message_at}`,
    (conversation) => {
      const preview = conversation.last_message.trim();
      const title = `New message from ${conversation.person.full_name}`;
      const body = preview.length > PREVIEW_LENGTH ? `${preview.slice(0, PREVIEW_LENGTH)}...` : preview || "Sent you a file";
      const empId = conversation.person.emp_id;
      const isLookingAtMessages = document.hasFocus() && pathReference.current.startsWith("/messages");
      if (isLookingAtMessages) {
        // The conversation that is open already shows the message, so only the others float in.
        if (empId === null || empId !== getOpenConversation()) {
          floatingAlerts.show({
            key: `message-${empId ?? conversation.person.full_name}`,
            title,
            body,
            onOpen: () => navigate("/messages", { state: { openEmpId: empId } }),
          });
        }
        return;
      }
      showBrowserNotification({
        title,
        body,
        tag: `message-${empId ?? conversation.person.full_name}`,
        onClick: () => navigate("/messages"),
      });
    },
  );

  return null;
}
