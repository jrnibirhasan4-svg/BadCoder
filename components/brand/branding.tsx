"use client";
import * as React from "react";

export interface Branding {
  name: string;
  logo: string;
}
const Ctx = React.createContext<Branding>({ name: "BAD CODER", logo: "" });
export const BrandingProvider = Ctx.Provider;
export const useBranding = () => React.useContext(Ctx);
