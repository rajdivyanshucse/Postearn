import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  DEFAULT_MESSAGES_LIMIT,
  getConversationsRequest,
  getMessagesRequest,
  markConversationReadRequest,
  sendMessageRequest,
} from '../services/messageService.js';
import { extractApiError } from '../services/api.js';
import ThemeSelector from '../components/common/ThemeSelector.jsx';
import ConversationList from '../components/messages/ConversationList.jsx';
import ChatWindow from '../components/messages/ChatWindow.jsx';
import styles from './MessagesPage.module.css';

const POLL_INTERVAL_MS = 5000;

const sortMessagesChronologically = (list) =>
  [...list].sort((a, b) => {
    const dt = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (dt !== 0) return dt;
    return String(a._id).localeCompare(String(b._id));
  });

const mergeMessages = (existing, incoming) => {
  const byId = new Map();
  for (const m of existing) {
    if (m?._id) byId.set(m._id, m);
  }
  for (const m of incoming) {
    if (m?._id) byId.set(m._id, m);
  }
  return sortMessagesChronologically([...byId.values()]);
};

const generateClientMessageId = () =>
  `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

export default function MessagesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeConversationId = searchParams.get('conversation') || '';

  const [conversations, setConversations] = useState([]);
  const [isLoadingConversations, setIsLoadingConversations] = useState(true);
  const [conversationsError, setConversationsError] = useState('');

  const [messages, setMessages] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState('');
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState('');

  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [scrollTriggerKey, setScrollTriggerKey] = useState(0);

  const activeConvRef = useRef(activeConversationId);
  const historySeqRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const pendingSendRef = useRef(false);
  const draftClientIdRef = useRef('');
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    activeConvRef.current = activeConversationId;
  }, [activeConversationId]);

  const loadConversations = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setIsLoadingConversations(true);
      setConversationsError('');
    }

    try {
      const data = await getConversationsRequest();
      if (!isMountedRef.current) return;
      setConversations(Array.isArray(data?.conversations) ? data.conversations : []);
    } catch (error) {
      if (!isMountedRef.current || silent) return;
      setConversationsError(
        extractApiError(error, 'Could not load conversations. Please try again.').message
      );
    } finally {
      if (isMountedRef.current && !silent) {
        setIsLoadingConversations(false);
      }
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const loadLatestMessages = useCallback(
    async (conversationId, { silent = false } = {}) => {
      if (!conversationId) return;

      const seq = historySeqRef.current + 1;
      historySeqRef.current = seq;

      if (!silent) {
        loadingMoreRef.current = false;
        setMessages([]);
        setNextCursor(null);
        setHasMore(false);
        setIsLoadingMessages(true);
        setMessagesError('');
        setIsLoadingMore(false);
        setLoadMoreError('');
        setSendError('');
      }

      try {
        const data = await getMessagesRequest(conversationId, {
          limit: DEFAULT_MESSAGES_LIMIT,
        });

        // Stale response protection across conversation switches & overlapping polls
        if (
          !isMountedRef.current ||
          historySeqRef.current !== seq ||
          activeConvRef.current !== conversationId
        ) {
          return;
        }

        const fetched = Array.isArray(data?.messages) ? data.messages : [];
        if (silent) {
          setMessages((prev) => mergeMessages(prev, fetched));
        } else {
          setMessages(sortMessagesChronologically(fetched));
          setHasMore(Boolean(data?.pagination?.hasMore));
          setNextCursor(data?.pagination?.nextCursor || null);
        }

        // Update conversation metadata preview if present
        if (data?.conversation?._id) {
          setConversations((prev) => {
            const exists = prev.some((c) => c._id === data.conversation._id);
            if (!exists) return [data.conversation, ...prev];
            return prev;
          });
        }

        // Mark unread incoming messages as read when conversation is actively viewed
        const hasUnreadIncoming = fetched.some((m) => !m.isOwn && !m.isRead);
        if (!silent || hasUnreadIncoming) {
          markConversationReadRequest(conversationId)
            .then(() => {
              if (!isMountedRef.current) return;
              setConversations((prev) =>
                prev.map((c) => (c._id === conversationId ? { ...c, unreadCount: 0 } : c))
              );
            })
            .catch(() => {});
        }
      } catch (error) {
        if (
          !isMountedRef.current ||
          historySeqRef.current !== seq ||
          activeConvRef.current !== conversationId ||
          silent
        ) {
          return;
        }
        setMessagesError(
          extractApiError(error, 'Could not load messages. Please try again.').message
        );
      } finally {
        if (
          isMountedRef.current &&
          historySeqRef.current === seq &&
          !silent
        ) {
          setIsLoadingMessages(false);
        }
      }
    },
    []
  );

  // Load selected conversation + 5s visibility-aware polling
  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      setNextCursor(null);
      setHasMore(false);
      setIsLoadingMessages(false);
      setMessagesError('');
      return undefined;
    }

    loadLatestMessages(activeConversationId, { silent: false });

    const intervalId = window.setInterval(() => {
      if (document.hidden) return;
      loadLatestMessages(activeConversationId, { silent: true });
      loadConversations({ silent: true });
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (!document.hidden && activeConvRef.current === activeConversationId) {
        loadLatestMessages(activeConversationId, { silent: true });
        loadConversations({ silent: true });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeConversationId, loadLatestMessages, loadConversations]);

  const handleSelectConversation = (conversationId) => {
    setDraft('');
    setSendError('');
    draftClientIdRef.current = '';
    setSearchParams({ conversation: conversationId });
  };

  const handleBackToList = () => {
    setSearchParams({});
  };

  const handleLoadOlder = async () => {
    if (!activeConversationId || !hasMore || !nextCursor || loadingMoreRef.current) {
      return;
    }

    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    setLoadMoreError('');
    const targetConvId = activeConversationId;

    try {
      const data = await getMessagesRequest(targetConvId, {
        limit: DEFAULT_MESSAGES_LIMIT,
        cursor: nextCursor,
      });

      if (!isMountedRef.current || activeConvRef.current !== targetConvId) {
        return;
      }

      const older = Array.isArray(data?.messages) ? data.messages : [];
      setMessages((prev) => mergeMessages(older, prev));
      setHasMore(Boolean(data?.pagination?.hasMore));
      setNextCursor(data?.pagination?.nextCursor || null);
    } catch (error) {
      if (!isMountedRef.current || activeConvRef.current !== targetConvId) {
        return;
      }
      setLoadMoreError(
        extractApiError(error, 'Could not load older messages. Please try again.').message
      );
    } finally {
      loadingMoreRef.current = false;
      if (isMountedRef.current) {
        setIsLoadingMore(false);
      }
    }
  };

  const handleDraftChange = (nextValue) => {
    setDraft(nextValue);
    draftClientIdRef.current = '';
    if (sendError) {
      setSendError('');
    }
  };

  const handleSendMessage = async () => {
    const trimmed = draft.trim();
    if (!activeConversationId || !trimmed || pendingSendRef.current) {
      return;
    }

    pendingSendRef.current = true;
    setIsSending(true);
    setSendError('');

    if (!draftClientIdRef.current) {
      draftClientIdRef.current = generateClientMessageId();
    }
    const clientMessageId = draftClientIdRef.current;
    const targetConvId = activeConversationId;

    try {
      const data = await sendMessageRequest(targetConvId, {
        text: trimmed,
        clientMessageId,
      });

      if (!isMountedRef.current) return;
      if (!data?.message?._id) {
        setSendError('Message could not be confirmed. Please try again.');
        return;
      }

      const confirmed = data.message;
      if (activeConvRef.current === targetConvId) {
        setMessages((prev) => mergeMessages(prev, [confirmed]));
        setScrollTriggerKey((k) => k + 1);
      }

      // Update conversation preview and bubble conversation to the top
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c._id === targetConvId
            ? {
                ...c,
                lastMessage: {
                  _id: confirmed._id,
                  sender: confirmed.sender,
                  text: confirmed.text,
                  createdAt: confirmed.createdAt,
                },
                lastMessageAt: confirmed.createdAt,
                unreadCount: 0,
              }
            : c
        );
        return updated.sort(
          (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
        );
      });

      setDraft('');
      draftClientIdRef.current = '';
    } catch (error) {
      if (!isMountedRef.current) return;
      // Preserve draft & clientMessageId so retry is safe and idempotent
      setSendError(extractApiError(error, 'Could not send message. Please try again.').message);
    } finally {
      pendingSendRef.current = false;
      if (isMountedRef.current) {
        setIsSending(false);
      }
    }
  };

  const activeConversation =
    conversations.find((c) => c._id === activeConversationId) || null;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link to="/" className={styles.brand} aria-label="Postearn home">
            <img src="/logo.png" alt="Postearn" className={styles.brandLogo} />
          </Link>

          <nav className={styles.nav} aria-label="Primary navigation">
            <Link to="/" className={styles.navLink}>
              Feed
            </Link>
            <Link to="/search" className={styles.navLink}>
              Search
            </Link>
            {user?.username ? (
              <Link to={`/profile/${user.username}`} className={styles.navLink}>
                Profile
              </Link>
            ) : null}
            <ThemeSelector compact />
          </nav>
        </div>
      </header>

      <main className={styles.main}>
        <div
          className={`${styles.layout} ${activeConversationId ? styles.chatActive : ''}`}
        >
          <div className={styles.sidebarPane}>
            <ConversationList
              conversations={conversations}
              activeConversationId={activeConversationId}
              isLoading={isLoadingConversations}
              error={conversationsError}
              onRetry={() => loadConversations({ silent: false })}
              onSelectConversation={handleSelectConversation}
            />
          </div>

          <div className={styles.chatPane}>
            <ChatWindow
              conversation={activeConversation}
              messages={messages}
              isLoading={isLoadingMessages}
              error={messagesError}
              onRetry={() => loadLatestMessages(activeConversationId, { silent: false })}
              hasMore={hasMore}
              isLoadingMore={isLoadingMore}
              loadMoreError={loadMoreError}
              onLoadMore={handleLoadOlder}
              draft={draft}
              onDraftChange={handleDraftChange}
              onSend={handleSendMessage}
              isSending={isSending}
              sendError={sendError}
              onBack={handleBackToList}
              scrollTriggerKey={scrollTriggerKey}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
