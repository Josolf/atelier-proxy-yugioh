import { createContext, useContext } from "react";
export const RenderCardContext = createContext<any>(null);
export function useCard() {
  return { card: useContext(RenderCardContext) };
}
