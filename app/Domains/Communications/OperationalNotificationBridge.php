<?php

declare(strict_types=1);

namespace App\Domains\Communications;

use App\Models\Branch;
use App\Models\Company;
use App\Models\LorryReceipt;
use App\Models\User;

/**
 * Maps authoritative domain outcomes to in-app operational notifications.
 */
final class OperationalNotificationBridge
{
    public function __construct(
        private readonly CommunicationEventDispatcher $dispatcher,
    ) {}

    public function biltyCreated(
        Company $company,
        Branch $branch,
        LorryReceipt $lorryReceipt,
        User $actor,
    ): void {
        $title = sprintf('Bilty %s created', $lorryReceipt->lr_number);
        $body = sprintf(
            'Bilty %s was created at %s · %s.',
            $lorryReceipt->lr_number,
            $company->name,
            $branch->name,
        );

        $this->dispatcher->dispatchInAppAfterCommit(
            recipients: [$actor],
            eventCode: 'bilty.created',
            category: 'operations',
            title: $title,
            body: $body,
            company: $company,
            branchId: $branch->id,
            routeName: 'branch.lorry-receipts.show',
            routeParams: ['lorryReceipt' => $lorryReceipt->id],
            dedupeKey: 'bilty-created:'.$lorryReceipt->id,
        );
    }
}
