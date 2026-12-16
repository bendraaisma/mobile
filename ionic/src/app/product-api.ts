export const PRODUCT_API_BACKENDS = [
  { value: 'springboot', label: 'Spring Boot' },
  { value: 'quarkus', label: 'Quarkus' },
  { value: 'micronaut', label: 'Micronaut' },
  { value: 'django', label: 'Django' },
  { value: 'fast', label: 'FastAPI' },
  { value: 'aspnet', label: 'ASP.NET Core' },
  { value: 'nestjs', label: 'NestJS' },
] as const;

export type ProductApiBackend = (typeof PRODUCT_API_BACKENDS)[number]['value'];

export interface ProductBackendSelection {
  readonly backend: ProductApiBackend;
}
