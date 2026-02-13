import { useState } from "react";
import { Send } from "lucide-react";

const EXAMPLE_PROMPTS = [
  "Make a traffic light system with red/yellow/green LEDs cycling every 3 seconds. Use a button to switch between normal and blinking-yellow mode.",
  "Create a 4-bit binary counter using 4 green LEDs. Button increments the count; long press resets.",
  "LED chaser (Knight Rider): 5 red LEDs back and forth, speed controlled by button (slow/fast toggle).",
  "Reaction timer game: press button to start, wait random 2\u20135 seconds, then turn on LED; user presses button; show reaction time on Serial.",
  "Morse code flasher: type a word in code, blink LED in morse; button changes word.",
];

export function AiChat() {
  const [input, setInput] = useState("");

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b border-gray-700 shrink-0">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">AI Assistant</h3>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <p className="text-xs text-gray-500">Ask the AI to design circuits, generate code, or help debug.</p>
        <div className="space-y-1">
          {EXAMPLE_PROMPTS.map((prompt, i) => (
            <button
              key={i}
              onClick={() => setInput(prompt)}
              className="block w-full text-left text-xs text-teal-400 hover:text-teal-300 p-1.5 rounded hover:bg-gray-800 truncate"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>
      <div className="p-2 border-t border-gray-700 shrink-0 flex gap-2">
        <input
          className="flex-1 bg-gray-800 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-teal-500"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Describe your circuit..."
          onKeyDown={(e) => { if (e.key === "Enter" && input.trim()) { /* stub */ } }}
        />
        <button className="p-2 bg-teal-600 hover:bg-teal-700 rounded" title="Send">
          <Send size={14} />
        </button>
      </div>
    </div>
  );
}
