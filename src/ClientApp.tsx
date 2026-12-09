"use client";

import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";

export default function ClientApp() {
  return (
    <BrowserRouter>
      <App />
    </BrowserRouter>
  );
}
