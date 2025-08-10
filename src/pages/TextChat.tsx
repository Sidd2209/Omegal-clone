import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { disconnectChat, receiveMessages, sendMessage, startChat } from "@/lib/chatApi";
import { useNavigate } from "react-router-dom";

interface ChatMsg {
  id: string;
  from: "You" | "Stranger";
  text: string;
  time: number;
}

const POLL_INTERVAL = 2500;

const TextChat = () => {
  const { toast } = useToast();
  const navigate = useNavigate();

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");

  const pollRef = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    document.title = "Text Chat — Chat with a Stranger";
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const canSend = useMemo(() => !!sessionId && input.trim().length > 0, [sessionId, input]);

  const start = async () => {
    try {
      setConnecting(true);
      const { session_id } = await startChat();
      setSessionId(session_id);
      setWaiting(true);
      startPolling(session_id);
      toast({ title: "Connecting", description: "Waiting for partner..." });
    } catch (e: any) {
      toast({ title: "Start failed", description: e?.message || "" });
    } finally {
      setConnecting(false);
    }
  };

  const startPolling = (sid: string) => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(async () => {
      try {
        const res = await receiveMessages(sid);
        if (res.disconnected) {
          toast({ title: "Partner left", description: "Returning to home" });
          await disconnect();
          navigate("/");
          return;
        }
        if (res.messages && res.messages.length) {
          setWaiting(false);
          setMessages(prev => [
            ...prev,
            ...res.messages.map((m, i) => ({
              id: `${Date.now()}-${i}`,
              from: (m.from === "you" ? "You" : "Stranger") as "You" | "Stranger",
              text: m.text,
              time: Date.now(),
            })),
          ]);
        }
      } catch (e) {
        // keep polling
      }
    }, POLL_INTERVAL) as unknown as number;
  };

  const onSend = async () => {
    if (!sessionId || !input.trim()) return;
    const text = input.trim();
    setInput("");
    setMessages(prev => [...prev, { id: `${Date.now()}`, from: "You", text, time: Date.now() }]);
    try {
      await sendMessage(sessionId, text);
    } catch (e: any) {
      toast({ title: "Send failed", description: e?.message || "" });
    }
  };

  const disconnect = async () => {
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = null;
    try {
      if (sessionId) await disconnectChat(sessionId);
    } catch { }
    setSessionId(null);
  };

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, []);

  return (
    <main className="min-h-screen bg-background">
      <section className="container py-6 md:py-10">
        <header className="mb-6">
          <h1 className="text-3xl md:text-4xl font-bold">Text Chat</h1>
          <p className="text-muted-foreground">Simple, clean, and instant messaging with a random partner.</p>
        </header>

        <div className="flex flex-wrap gap-3 mb-4">
          <Button onClick={start} disabled={connecting || !!sessionId} size="lg">
            {connecting ? "Starting..." : "Start Chat"}
          </Button>
          <Button onClick={disconnect} variant="destructive" disabled={!sessionId} size="lg">
            Disconnect
          </Button>
        </div>

        {waiting && (
          <div className="mb-3 text-sm text-muted-foreground">Connecting... Waiting for partner...</div>
        )}

        <article className="rounded-lg border bg-card p-0 overflow-hidden">
          <div className="h-[55vh] md:h-[60vh] overflow-y-auto p-4 space-y-4 bg-secondary">
            {messages.map(m => (
              <div key={m.id} className="animate-fade-in">
                <div className="text-xs text-muted-foreground mb-1">{m.from}</div>
                <div className="inline-block px-3 py-2 rounded-lg bg-background border">
                  {m.text}
                </div>
              </div>
            ))}
            {messages.length === 0 && (
              <p className="text-sm text-muted-foreground">No messages yet.</p>
            )}
            <div ref={endRef} />
          </div>

          <div className="p-3 border-t bg-card">
            <div className="flex items-center gap-2">
              <Input
                placeholder="Type a message"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") onSend(); }}
                disabled={!sessionId}
              />
              <Button onClick={onSend} disabled={!canSend}>Send</Button>
            </div>
          </div>
        </article>
      </section>
    </main>
  );
};

export default TextChat;
