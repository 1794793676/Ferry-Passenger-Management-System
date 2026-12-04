import { createApp } from "vue";
import App from "./App.vue";
import { installOceanMotion } from "./design-system/ocean-motion";
import "./style.css";

const app = createApp(App);
app.onUnmount(installOceanMotion());
app.mount("#app");
