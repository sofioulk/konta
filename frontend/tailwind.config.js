export default {
  content: ["./index.html", "./src/**/*.js"],
  theme: {
    extend: {
      colors: {
        bg: "var(--bg)",
        surface: "var(--surface)",
        text: "var(--text)",
        muted: "var(--muted)",
        violet: "var(--violet)",
        cyan: "var(--cyan)",
      },
    },
  },
  plugins: [],
};
