'use client';

import React, { useEffect, useState, useRef } from 'react';
import { subscribe } from '../../lib/subscribe';
import {
  Send,
  UserCircle,
  Paperclip,
  FileIcon,
  Loader2,
  Image as ImageIcon,
  Download,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '@clerk/nextjs';
import { toast } from 'sonner';
import { uploadChatAttachment } from '../../app/actions/chat';

interface Message {
  id: string;
  senderId: string;
  content: string;
  createdAt: Date | string;
  fileUrl?: string;
}

interface ChatRoomProps {
  gigId: string;
  className?: string;
  title?: string;
  subtitle?: string;
}

export function ChatRoom({ gigId, className, title, subtitle }: ChatRoomProps) {
  const { userId } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const refresh = React.useCallback(
    async (signal?: AbortSignal) => {
      try {
        const res = await fetch('/api/messages?gigId=' + gigId, { signal });
        if (!res.ok) throw Error();
        const { data } = await res.json();
        if (!signal?.aborted) {
          setMessages(data);
          setError('');
        }
      } catch {
        if (!signal?.aborted) setError('Chat unavailable. Check your access.');
      }
    },
    [gigId],
  );
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const load = () => void refresh(controller.signal);
    load();
    const close = subscribe(load, setIsConnected);
    return () => {
      controller.abort();
      close?.();
    };
  }, [refresh, userId]);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages]);
  async function save(content: string, fileUrl?: string) {
    const res = await fetch('/api/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gigId, content, fileUrl }),
    });
    if (!res.ok) throw Error();
    await refresh();
  }
  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || sending) return;
    setSending(true);
    try {
      await save(input);
      setInput('');
    } catch {
      toast.error('Message not sent. Retry.');
    } finally {
      setSending(false);
    }
  }
  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const data = new FormData();
      data.append('file', file);
      data.append('gigId', gigId);
      await save(file.name, await uploadChatAttachment(data));
    } catch {
      toast.error('Attachment not sent.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }
  return (
    <div
      className={
        className ||
        'flex flex-col h-[500px] bg-card border-2 border-border shadow-sm rounded-2xl overflow-hidden'
      }
    >
      <div className="p-4 border-b border-border bg-secondary flex items-center gap-3 shrink-0">
        <div
          className={`h-2 w-2 rounded-full ${isConnected ? 'bg-success' : 'bg-warning'} animate-pulse`}
        />
        <div>
          <h3 className="font-medium text-foreground">{title || 'Project Chat Room'}</h3>
          <p className="text-xs">
            {error || (isConnected ? 'Live updates' : 'Live updates offline')} ·{' '}
            <button onClick={() => void refresh()}>Refresh</button>
          </p>
          {subtitle && <p className="text-xs text-text-secondary">{subtitle}</p>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-border scrollbar-track-transparent">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-muted-foreground text-sm text-center px-4">
            No messages yet. Send a message to start collaborating!
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderId === userId;
            return (
              <div
                key={msg.id}
                className={`flex items-end gap-2 ${isMe ? 'justify-end' : 'justify-start'}`}
              >
                {!isMe && <UserCircle className="h-6 w-6 text-muted-foreground/50 mb-1" />}
                <div
                  className={`max-w-[75%] px-4 py-2 rounded-2xl ${
                    isMe
                      ? 'bg-accent-primary text-white rounded-br-sm shadow-sm'
                      : 'bg-secondary border border-border text-foreground rounded-bl-sm'
                  }`}
                >
                  {msg.fileUrl ? (
                    <div className="flex flex-col gap-2">
                      <p className="text-sm font-medium opacity-90">{msg.content}</p>
                      {msg.fileUrl.match(/\.(jpeg|jpg|gif|png|webp)$/i) ? (
                        <a
                          href={msg.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block mt-1 overflow-hidden rounded-xl border border-white/20"
                        >
                          <img
                            src={msg.fileUrl}
                            alt="Attachment"
                            className="max-w-full max-h-48 object-cover hover:scale-105 transition-transform"
                          />
                        </a>
                      ) : (
                        <div
                          className={`flex flex-col gap-2 p-3 rounded-lg border ${isMe ? 'bg-white/10 border-white/20' : 'bg-background border-border'}`}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <FileIcon className="h-5 w-5 shrink-0" />
                            <span className="text-xs font-semibold truncate max-w-[150px]">
                              Document Attachment
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <a
                              href={msg.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${isMe ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-surface hover:bg-surface-hover text-foreground border border-border'}`}
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Preview
                            </a>
                            <a
                              href={
                                msg.fileUrl.includes('/raw/')
                                  ? msg.fileUrl
                                  : msg.fileUrl.replace('/upload/', '/upload/fl_attachment/')
                              }
                              download
                              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${isMe ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-accent-primary hover:bg-accent-hover text-white'}`}
                            >
                              <Download className="h-3.5 w-3.5" />
                              Download
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm">{msg.content}</p>
                  )}
                </div>
              </div>
            );
          })
        )}

        <div ref={messagesEndRef} />
      </div>

      <div className="p-3 border-t border-border bg-background">
        <form onSubmit={handleSendMessage} className="flex gap-2 items-center">
          <input
            type="file"
            className="hidden"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/*,.pdf,.doc,.docx"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="p-2.5 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-colors flex-shrink-0"
          >
            {isUploading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Paperclip className="h-5 w-5" />
            )}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
            }}
            placeholder="Type a message..."
            className="flex-1 bg-card border border-border rounded-lg px-4 py-2 text-sm input-focus placeholder:text-muted-foreground/50"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="bg-accent-primary hover:bg-accent-hover text-white p-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
