export const PRODUCT_API_BACKENDS = [
  { value: 'springboot', language: 'Java', label: 'Spring Boot' },
  { value: 'quarkus', language: 'Java', label: 'Quarkus' },
  { value: 'micronaut', language: 'Java', label: 'Micronaut' },
  { value: 'django', language: 'Python', label: 'Django' },
  { value: 'fast', language: 'Python', label: 'FastAPI' },
  { value: 'aspnet', language: 'C#', label: 'ASP.NET Core' },
  { value: 'nestjs', language: 'Node.js', label: 'NestJS' },
] as const;

export type ProductApiBackend = (typeof PRODUCT_API_BACKENDS)[number]['value'];

export interface ProductBackendSelection {
  readonly backend: ProductApiBackend;
}
