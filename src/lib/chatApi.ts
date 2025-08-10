export type Role = "you" | "stranger";

export const API_ENDPOINTS = {
  startText: "/start",
  startVideo: "/start_video",
  send: "/send",
  receive: "/receive",
  disconnect: "/disconnect",
} as const;

async function jsonFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Request failed ${res.status}: ${text || res.statusText}`);
  }
  return (await res.json()) as T;
}

export async function startChat(): Promise<{ session_id: string }> {
  return jsonFetch(API_ENDPOINTS.startText, { method: "POST", body: JSON.stringify({}) });
}

export async function startVideoChat(): Promise<{ session_id: string }> {
  return jsonFetch(API_ENDPOINTS.startVideo, { method: "POST", body: JSON.stringify({}) });
}

export async function sendMessage(sessionId: string, message: string): Promise<{ ok: boolean }>{
  return jsonFetch(API_ENDPOINTS.send, {
    method: "POST",
    body: JSON.stringify({ session_id: sessionId, message }),
  });
}

export type ReceiveResponse = {
  messages?: { from: Role; text: string; timestamp?: string }[];
  events?: string[];
  disconnected?: boolean;
};

export async function receiveMessages(sessionId: string): Promise<ReceiveResponse> {
  return jsonFetch(API_ENDPOINTS.receive, {
    method: "POST",
    body: JSON.stringify({ session_id: sessionId }),
  });
}

export async function disconnectChat(sessionId: string): Promise<{ ok: boolean }>{
  return jsonFetch(API_ENDPOINTS.disconnect, {
    method: "POST",
    body: JSON.stringify({ session_id: sessionId }),
  });
}
