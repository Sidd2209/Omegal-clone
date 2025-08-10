import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { disconnectChat, receiveMessages, sendMessage, startVideoChat } from "@/lib/chatApi";
import { useNavigate } from "react-router-dom";

interface ChatMsg {
  id: string;
  from: "You" | "Stranger";
  text: string;
  time: number;
}

const POLL_INTERVAL = 2500;

const VideoChat = () => {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [connecting, setConnecting] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [input, setInput] = useState("");

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    document.title = "Video Chat — Chat with a Stranger";
  }, []);

  const canSend = useMemo(() => !!sessionId && input.trim().length > 0, [sessionId, input]);

  const start = async () => {
    try {
      setConnecting(true);
      const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = media;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = media;
        localVideoRef.current.muted = true;
        await localVideoRef.current.play().catch(() => {});
      }
      const { session_id } = await startVideoChat();
      setSessionId(session_id);
      setWaiting(true);
      startPolling(session_id);
      toast({ title: "Connected", description: "Waiting for a partner..." });
    } catch (e: any) {
      toast({ title: "Camera/Mic error", description: e?.message || "Permission needed" });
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
        // silent fail to keep polling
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
    } catch {}
    setSessionId(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  const toggleMute = () => {
    const stream = streamRef.current;
    if (!stream) return;
    stream.getAudioTracks().forEach(t => (t.enabled = !t.enabled));
  };

  const toggleVideo = () => {
    const stream = streamRef.current;
    if (!stream) return;
    stream.getVideoTracks().forEach(t => (t.enabled = !t.enabled));
  };

  useEffect(() => {
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    };
  }, []);

  return (
    <main className="min-h-screen bg-background">
      <section className="container py-6 md:py-10">
        <header className="mb-6">
          <h1 className="text-3xl md:text-4xl font-bold">Video Chat</h1>
          <p className="text-muted-foreground">Connect instantly and chat while on video.</p>
        </header>

        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <article className="rounded-lg border bg-card p-3">
                <h2 className="text-sm font-medium mb-2">Your Video</h2>
                <div className="aspect-video rounded-md overflow-hidden bg-secondary">
                  <video ref={localVideoRef} className="w-full h-full object-cover" playsInline />
                </div>
              </article>
              <article className="rounded-lg border bg-card p-3 relative">
                <h2 className="text-sm font-medium mb-2">Stranger’s Video</h2>
                <div className="aspect-video rounded-md overflow-hidden bg-secondary grid place-items-center">
                  {/* Remote video would be rendered here when backend provides stream */}
                  <video ref={remoteVideoRef} className="w-full h-full object-cover hidden" playsInline />
                  {waiting && (
                    <span className="text-sm text-muted-foreground">Waiting for a partner...</span>
                  )}
                </div>
              </article>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button onClick={start} disabled={connecting || !!sessionId} size="lg">
                {connecting ? "Starting..." : "Start"}
              </Button>
              <Button onClick={disconnect} variant="destructive" disabled={!sessionId} size="lg">
                Disconnect
              </Button>
              <Button onClick={toggleMute} variant="secondary" disabled={!sessionId} size="lg">
                Mute
              </Button>
              <Button onClick={toggleVideo} variant="secondary" disabled={!sessionId} size="lg">
                Stop Video
              </Button>
            </div>
          </div>

          <aside className="rounded-lg border bg-card p-3 flex flex-col max-h-[70vh]">
            <h2 className="text-sm font-medium mb-2">Chat</h2>
            <div className="flex-1 overflow-y-auto rounded-md bg-secondary p-3 space-y-3">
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
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Input
                placeholder="Type a message"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onSend();
                }}
                disabled={!sessionId}
              />
              <Button onClick={onSend} disabled={!canSend}>Send</Button>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
};

export default VideoChat;
