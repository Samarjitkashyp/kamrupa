import React, { useCallback, useEffect, useState } from 'react';
import { chatApi, usersApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { ConversationOut, MessageOut, UserPublic } from '../types';
import { timeAgo } from '../utils/format';
import { Avatar } from './Avatar';
import { CloseIcon } from './Icons';

interface MessengerModalProps {
  open: boolean;
  initialPartnerId: number | null;
  onClose: () => void;
}

export function MessengerModal({
  open,
  initialPartnerId,
  onClose,
}: MessengerModalProps) {
  const { currentUser } = useAuth();
  const { showToast } = useToast();

  const [conversations, setConversations] = useState<ConversationOut[]>([]);
  const [contacts, setContacts] = useState<UserPublic[]>([]);
  const [activeUserId, setActiveUserId] = useState<number | null>(initialPartnerId);
  const [messages, setMessages] = useState<MessageOut[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const loadConversations = useCallback(async () => {
    try {
      const [convs, users] = await Promise.all([
        chatApi.listConversations(),
        usersApi.discover(),
      ]);
      setConversations(convs);
      setContacts(users);
    } catch {
      // ignore
    }
  }, []);

  const loadThread = useCallback(async (partnerId: number) => {
    try {
      const list = await chatApi.getThread(partnerId);
      setMessages(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void loadConversations();
    if (initialPartnerId) {
      setActiveUserId(initialPartnerId);
    }
  }, [open, initialPartnerId, loadConversations]);

  useEffect(() => {
    if (!open || !activeUserId) return;
    void loadThread(activeUserId);
    const t = window.setInterval(() => {
      void loadThread(activeUserId);
    }, 5000);
    return () => window.clearInterval(t);
  }, [open, activeUserId, loadThread]);

  if (!open || !currentUser) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUserId || !text.trim()) return;
    setSending(true);
    try {
      const msg = await chatApi.send({
        receiver_id: activeUserId,
        text: text.trim(),
      });
      setMessages((prev) => [...prev, msg]);
      setText('');
      void loadConversations();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send message', true);
    } finally {
      setSending(false);
    }
  };

  const activePartner =
    conversations.find((c) => c.user_id === activeUserId) ||
    contacts.find((u) => u.id === activeUserId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-3xl h-[80vh] bg-white rounded-xl shadow-2xl border border-[#dddfe2] flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[#e4e6eb] flex items-center justify-between">
          <h3 className="font-bold text-lg text-[#050505]">Messenger</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#e4e6eb] hover:bg-[#d8dadf] text-[#606770] flex items-center justify-center"
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-12 min-h-0">
          {/* Left: Conversations & Contacts */}
          <div className="col-span-4 border-r border-[#e4e6eb] overflow-y-auto p-2 space-y-1">
            <div className="px-2 py-1 text-xs font-bold text-[#65676b] uppercase">
              Chats
            </div>
            {conversations.map((c) => (
              <button
                key={c.user_id}
                type="button"
                onClick={() => setActiveUserId(c.user_id)}
                className={`w-full flex items-center gap-2.5 p-2 rounded-lg text-left transition ${
                  activeUserId === c.user_id ? 'bg-[#e7f3ff]' : 'hover:bg-[#f0f2f5]'
                }`}
              >
                <Avatar name={c.full_name || c.username} sizeClass="w-10 h-10" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#050505] truncate">
                    {c.full_name || c.username}
                  </div>
                  <div className="text-xs text-[#65676b] truncate">{c.last_message}</div>
                </div>
              </button>
            ))}

            <div className="px-2 pt-3 pb-1 text-xs font-bold text-[#65676b] uppercase">
              People
            </div>
            {contacts
              .filter((u) => !conversations.some((c) => c.user_id === u.id))
              .map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setActiveUserId(u.id)}
                  className={`w-full flex items-center gap-2.5 p-2 rounded-lg text-left transition ${
                    activeUserId === u.id ? 'bg-[#e7f3ff]' : 'hover:bg-[#f0f2f5]'
                  }`}
                >
                  <Avatar
                    src={u.avatar_url}
                    name={u.full_name || u.username}
                    sizeClass="w-9 h-9"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#050505] truncate">
                      {u.full_name || u.username}
                    </div>
                    <div className="text-xs text-[#65676b] truncate">@{u.username}</div>
                  </div>
                </button>
              ))}
          </div>

          {/* Right: Thread */}
          <div className="col-span-8 flex flex-col min-h-0">
            {activeUserId ? (
              <>
                <div className="px-4 py-2.5 border-b border-[#e4e6eb] flex items-center gap-2.5">
                  <Avatar
                    name={
                      activePartner
                        ? ('full_name' in activePartner ? activePartner.full_name : null) ||
                          activePartner.username
                        : `User #${activeUserId}`
                    }
                    sizeClass="w-9 h-9"
                  />
                  <div className="text-sm font-bold text-[#050505]">
                    {activePartner
                      ? ('full_name' in activePartner ? activePartner.full_name : null) ||
                        activePartner.username
                      : `User #${activeUserId}`}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#f9fafb]">
                  {messages.length === 0 ? (
                    <div className="text-center text-xs text-[#65676b] py-10">
                      Say hello to start the conversation!
                    </div>
                  ) : (
                    messages.map((m) => {
                      const mine = m.sender_id === currentUser.id;
                      return (
                        <div
                          key={m.id}
                          className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[75%] px-3.5 py-2 rounded-2xl text-sm ${
                              mine
                                ? 'bg-[#1877f2] text-white'
                                : 'bg-[#e4e6eb] text-[#050505]'
                            }`}
                          >
                            <div>{m.text}</div>
                            <div
                              className={`text-[10px] mt-0.5 ${
                                mine ? 'text-white/75' : 'text-[#65676b]'
                              }`}
                            >
                              {timeAgo(m.created_at)}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <form
                  onSubmit={handleSend}
                  className="p-3 border-t border-[#e4e6eb] flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Aa"
                    className="flex-1 px-4 py-2 rounded-full bg-[#f0f2f5] text-sm text-[#050505] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !text.trim()}
                    className="px-4 py-2 rounded-full bg-[#1877f2] hover:bg-[#166fe5] disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    Send
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-[#65676b]">
                Select a conversation to start messaging.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
