"use client";
import * as React from "react";

export interface Branding {
  name: string;
  logo: string;
}

const Ctx = React.createContext<Branding>({ name: "BAD CODER", logo: "" });

// Export a real Client Component wrapper. Do not export Ctx.Provider directly
// across the Server/Client boundary: React may treat the context object as a
// lazy component during production hydration.
export function BrandingProvider({
  value,
  children,
}: {
  value: Branding;
  children: React.ReactNode;
}) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useBranding = () => React.useContext(Ctx);
