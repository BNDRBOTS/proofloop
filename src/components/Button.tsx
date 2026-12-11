import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  secondary?: boolean;
};

export function Button({ children, secondary = false, className = "", ...rest }: Props) {
  return (
    <button
      {...rest}
      className={`${secondary ? "proofloop-button-secondary" : "proofloop-button"} ${className}`}
    >
      {children}
    </button>
  );
}
