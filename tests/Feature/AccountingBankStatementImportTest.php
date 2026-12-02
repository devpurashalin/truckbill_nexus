<?php

use App\Domains\Accounting\AccountingActivationLifecycleService;
use App\Domains\Accounting\AccountingWorkspaceService;
use App\Domains\Accounting\Enums\AccountingVoucherStatus;
use App\Domains\Accounting\Enums\AccountingVoucherType;
use App\Domains\Accounting\SystemLedgerResolver;
use App\Domains\Accounting\VoucherPostingService;
use App\Models\BankStatementImport;
use App\Models\BankStatementLine;
use App\Support\Tenant\TenantContext;
use App\Support\Tenant\TenantContextHolder;
use Database\Seeders\RbacSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Database\Seeders\TdsReferenceRulesSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

require_once __DIR__.'/../Support/BrokerLorryHireHelpers.php';
require_once __DIR__.'/../Support/AccountingHttpHelpers.php';

beforeEach(function () {
    TenantContextHolder::clear();
    Cache::flush();
    (new RbacSeeder)->run();
    (new SubscriptionCatalogueSeeder)->run();
    (new TdsReferenceRulesSeeder)->run();
});

afterEach(function () {
    TenantContextHolder::clear();
});

test('bank statement csv import matches unique amount and clears reconciliation', function () {
    $ctx = brokerWorkspace(['accounting']);
    app(AccountingWorkspaceService::class)->bootstrap($ctx['company']);
    app(AccountingActivationLifecycleService::class)->activateCutover(
        $ctx['company']->fresh(),
        $ctx['owner'],
        null,
        $ctx['branch'],
    );

    TenantContextHolder::inject(new TenantContext(
        companyId: $ctx['company']->id,
        branchId: $ctx['branch']->id,
        ownerId: (string) $ctx['company']->owner_user_id,
        isInternal: false,
        isOwnerScope: true,
    ));

    $resolver = app(SystemLedgerResolver::class);
    $bank = $resolver->requireByName($ctx['company'], 'Bank');
    $cash = $resolver->requireByName($ctx['company'], 'Cash');

    $voucher = app(VoucherPostingService::class)->postManual(
        $ctx['company'],
        $ctx['owner'],
        [
            'voucher_type' => AccountingVoucherType::Contra,
            'voucher_date' => '2026-04-10',
            'narration' => 'Cash deposit UTR-9988',
            'source_type' => 'manual',
            'source_id' => 'bank-stmt-'.(string) Str::uuid(),
            'posting_purpose' => 'manual',
        ],
        [
            [
                'gl_ledger_id' => $bank->id,
                'debit_amount' => '1500.00',
                'credit_amount' => '0.00',
                'narration' => 'UTR-9988',
            ],
            [
                'gl_ledger_id' => $cash->id,
                'debit_amount' => '0.00',
                'credit_amount' => '1500.00',
                'narration' => 'Cash out',
            ],
        ],
        $ctx['branch'],
    );

    expect($voucher->status)->toBe(AccountingVoucherStatus::Posted);

    $csv = "Date,Narration,Reference,Debit,Credit\n2026-04-10,Cash deposit,UTR-9988,1500.00,0.00\n";
    $file = UploadedFile::fake()->createWithContent('statement.csv', $csv);

    accountingActAs($ctx, $ctx['owner']);
    $this->post(route('branch.accounting.reports.bank-reconciliation.import'), [
        'ledger_id' => $bank->id,
        'statement' => $file,
    ])->assertRedirect();

    expect(BankStatementImport::query()->where('company_id', $ctx['company']->id)->count())->toBe(1);
    $line = BankStatementLine::query()->where('company_id', $ctx['company']->id)->first();
    expect($line)->not->toBeNull()
        ->and($line->match_status)->toBe('matched')
        ->and($line->matched_voucher_line_id)->not->toBeNull();

    $bankLine = $voucher->lines()->where('gl_ledger_id', $bank->id)->first();
    expect($bankLine?->reconciliation_date?->toDateString())->toBe('2026-04-10');

    $dup = UploadedFile::fake()->createWithContent('statement-again.csv', $csv);
    accountingActAs($ctx, $ctx['owner']);
    $this->from(route('branch.accounting.reports.bank-reconciliation', ['ledger_id' => $bank->id]))
        ->post(route('branch.accounting.reports.bank-reconciliation.import'), [
            'ledger_id' => $bank->id,
            'statement' => $dup,
        ])
        ->assertRedirect()
        ->assertSessionHasErrors('statement');

    expect(BankStatementImport::query()->where('company_id', $ctx['company']->id)->count())->toBe(1);
});
