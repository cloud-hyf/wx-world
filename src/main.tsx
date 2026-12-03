import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import App from "./App";
import "./index.css";

// 必须早于任何 THREE.Color 的构造：关闭自动色彩管理后，代码里写的十六进制
// 就是最终呈现在屏幕上的值，配合 Canvas 的线性输出色彩空间做到「所见即所得」。
THREE.ColorManagement.enabled = false;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
