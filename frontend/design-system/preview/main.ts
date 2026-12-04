import { createApp } from "vue";
import Preview from "./Preview.vue";
import "./preview.css";
import "../ocean-motion.css";
import { installOceanMotion } from "../ocean-motion";

const app = createApp(Preview);
app.onUnmount(installOceanMotion());
app.mount("#preview");
