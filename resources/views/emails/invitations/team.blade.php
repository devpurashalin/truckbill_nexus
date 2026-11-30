@extends('emails.layout')

@section('content')
    @include('emails.partials.intro', [
        'greeting' => 'Hello,',
        'title' => "Join {$companyName} on ".config('mail-brand.name'),
        'highlight' => config('mail-brand.name'),
        'text' => "You have been invited to join {$companyName} on ".config('mail-brand.name').'. Accept the invitation to set up your access.',
        'buttonUrl' => $url,
        'buttonLabel' => 'Accept Invitation',
        'image' => 'hero-onboarding.png',
        'imageAlt' => 'Invitation',
    ])

    @include('emails.partials.fallback-url', ['url' => $url])

    @include('emails.partials.note', [
        'text' => 'This link is single-use and time-limited.',
    ])
@endsection
