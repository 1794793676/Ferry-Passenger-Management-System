import vue from "@vitejs/plugin-vue";
export default {
  plugins: [vue()],
  server: {
    proxy: { "^/api/": process.env.FERRY_API || "http://127.0.0.1:8080" },
  },
};
