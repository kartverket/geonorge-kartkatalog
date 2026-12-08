// setter basepath dersom den finnes i env
const rawBasePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
// Muliggjør at vi eks. kan sette basePath til / i workflow_dispatch eller andre miljøer.
// Next godtar ikke "/" som basePath, men vi ønsker å sette / som rot i workflow dispatch.
export const basePath = rawBasePath === "/" ? "" : rawBasePath;
export const bffPath = `${basePath}/bff`;

// Brukes for å skjule brødsmulesti ev. annet som dukker opp
export const isBeta = basePath === "/beta";
