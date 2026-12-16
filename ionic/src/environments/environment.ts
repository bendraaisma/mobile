// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  production: false,
  imageBaseUrl: '/image',
  aiApi: {
    springboot: '/api/springboot/ai',
    quarkus: '/api/quarkus/ai',
    micronaut: '/api/micronaut/ai',
    django: '/api/django/ai',
    fast: '/api/fast/ai',
    aspnet: '/api/aspnet/ai',
    nestjs: '/api/nestjs/ai',
  },
  productsApi: {
    springboot: '/api/springboot/products',
    quarkus: '/api/quarkus/products',
    micronaut: '/api/micronaut/products',
    django: '/api/django/products',
    fast: '/api/fast/products',
    aspnet: '/api/aspnet/products',
    nestjs: '/api/nestjs/products',
  },
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
