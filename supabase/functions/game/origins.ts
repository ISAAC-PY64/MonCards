// Endereços que podem chamar a função (CORS). O GitHub Actions reescreve este arquivo no
// deploy a partir de vars.SITE_ORIGIN. O secret ALLOWED_ORIGINS, se existir, tem prioridade.
export const DEFAULT_ALLOWED_ORIGINS: string[] = ['https://isaac-py64.github.io'];
