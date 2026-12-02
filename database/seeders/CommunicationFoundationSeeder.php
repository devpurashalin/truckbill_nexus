<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\CommunicationEvent;
use App\Models\CommunicationTemplate;
use Illuminate\Database\Seeder;

class CommunicationFoundationSeeder extends Seeder
{
    public function run(): void
    {
        $events = [
            ['code' => 'user.membership.deactivated', 'name' => 'Membership deactivated', 'category' => 'user_management', 'mandatory' => true],
            ['code' => 'user.membership.reactivated', 'name' => 'Membership reactivated', 'category' => 'user_management', 'mandatory' => true],
            ['code' => 'bilty.created', 'name' => 'Bilty created', 'category' => 'operations', 'mandatory' => false],
            ['code' => 'bilty.issued', 'name' => 'Bilty issued', 'category' => 'operations', 'mandatory' => false],
            ['code' => 'invoice.issued', 'name' => 'Customer invoice issued', 'category' => 'operations', 'mandatory' => false],
            ['code' => 'document.manual_share', 'name' => 'Manual document share', 'category' => 'communications', 'mandatory' => false],
        ];

        foreach ($events as $event) {
            CommunicationEvent::query()->updateOrCreate(
                ['code' => $event['code']],
                [
                    'name' => $event['name'],
                    'category' => $event['category'],
                    'mandatory' => $event['mandatory'],
                    'is_active' => true,
                ],
            );
        }

        $templates = [
            [
                'event_code' => 'user.membership.deactivated',
                'channel' => 'in_app',
                'name' => 'In-app membership deactivated',
                'subject' => null,
                'body' => 'Your access to {{company_name}} has been deactivated.',
                'variables' => ['company_name'],
            ],
            [
                'event_code' => 'document.manual_share',
                'channel' => 'email',
                'name' => 'Email document share',
                'subject' => '{{document_label}} from {{company_name}}',
                'body' => "Hello,\n\n{{message_preview}}\n\n— {{company_name}}",
                'variables' => ['document_label', 'company_name', 'message_preview'],
            ],
            [
                'event_code' => 'document.manual_share',
                'channel' => 'sms',
                'name' => 'SMS document share',
                'subject' => null,
                'body' => '{{company_name}}: {{document_label}} — {{short_link}}',
                'variables' => ['company_name', 'document_label', 'short_link'],
            ],
        ];

        foreach ($templates as $template) {
            CommunicationTemplate::query()->updateOrCreate(
                [
                    'event_code' => $template['event_code'],
                    'channel' => $template['channel'],
                    'name' => $template['name'],
                ],
                [
                    'language' => 'en',
                    'subject' => $template['subject'],
                    'body' => $template['body'],
                    'variables' => $template['variables'],
                    'approval_status' => 'approved',
                    'version' => 1,
                    'is_active' => true,
                ],
            );
        }
    }
}
