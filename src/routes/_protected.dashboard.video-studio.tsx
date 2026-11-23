import { createFileRoute } from "@tanstack/react-router";
import { VideoStudio } from "@/component/aiviso/video-studio";

export const Route = createFileRoute("/_protected/dashboard/video-studio")({
  head: () => ({ meta: [{ title: "Buat Video · AIVISO" }] }),
  component: VideoStudio,
});
