import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.gittok.app",
  appName: "GitTok",
  webDir: "out",
  backgroundColor: "#05060a",
  android: {
    backgroundColor: "#05060a",
    allowMixedContent: false,
  },
  server: {
    androidScheme: "https",
  },
  plugins: {
    SystemBars: {
      // Dark background behind the bars, with light icons, regardless of system theme.
      style: "DARK",
    },
  },
};

export default config;
