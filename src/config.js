export const ME = {
  name: "Dhawal Shinde",
  stages: [
    { url: "./pages/about.html", summary: "Intro, ratings and links", title: "Profile and CP stats", cost: 100, place: "Home", at: [-180, -480], color: 0xe8452c },
    { url: "./pages/education.html", summary: "PICT, 9.85 CGPA", title: "Education", cost: 150, place: "University", at: [-420, -180], color: 0xf2a93b },
    { url: "./pages/projects.html", summary: "Saraswati AI, SyncGrid and more", title: "Projects", cost: 250, place: "Tech park", at: [-420, 300], color: 0x2fb8a0 },
    { url: "./pages/experience.html", summary: "TCS Innovation Labs and Agribid", title: "Experience and skills", cost: 250, place: "Business tower", at: [-180, 180], color: 0x8a63d2 },
    { url: "./pages/resume.html", summary: "PDF, email and profiles", title: "Resume and contact", cost: 300, place: "Radio tower", at: [-480, -480], color: 0xff5fa2 }
  ]
};

export const $ = id => document.getElementById(id);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ASSET_VERSION = '1';
// Optional files present in public/, e.g. "models/plane.glb".
export const OPTIONAL_ASSETS = ['models/city.glb','models/airport_hangar.glb','models/airport_building.glb','models/ferris_wheel (1).glb','models/classic_muscle_car.glb','models/truck.glb','textures/asphalt_albedo.webp','textures/asphalt_normal.webp','textures/asphalt_roughness.webp','textures/concrete_albedo.webp','textures/concrete_normal.webp','textures/concrete_roughness.webp','textures/grass_albedo.webp','textures/grass_normal.webp','textures/grass_roughness.webp','textures/sky.hdr'];
export const events = [];
