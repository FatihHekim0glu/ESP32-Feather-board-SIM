import { forwardRef, type InputHTMLAttributes } from "react";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={`flex h-9 w-full rounded border border-gray-600 bg-gray-800 px-3 py-1 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-50 ${className ?? ""}`}
      {...props}
    />
  )
);
Input.displayName = "Input";
