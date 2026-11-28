<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Narrow public onboarding CORS is enforced explicitly by LeadOnboardingCors
    | on /api/v1/public/onboarding/* using config('lead_onboarding.allowed_origins').
    | Keeping global paths empty prevents Laravel's global HandleCors from
    | answering preflight OPTIONS requests with wildcard Access-Control-Allow-Origin.
    |
    */

    'paths' => [],

    'allowed_methods' => ['*'],

    'allowed_origins' => [],

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => false,
];
