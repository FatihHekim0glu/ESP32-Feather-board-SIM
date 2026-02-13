import type { AiMessage } from "../../types/shared";

export function AiMessageList({ messages }: { messages: AiMessage[] }) {
  if (messages.length === 0) {
    return <div className="p-3 text-xs text-gray-500">No messages yet.</div>;
  }
  return (
    <div className="space-y-2 p-3">
      {messages.map((msg, i) => (
        <div
          key={i}
          className={`p-2 rounded text-sm ${
            msg.role === "user"
              ? "bg-teal-900/30 ml-8"
              : "bg-gray-800 mr-8"
          }`}
        >
          {msg.content}
        </div>
      ))}
    </div>
  );
}
