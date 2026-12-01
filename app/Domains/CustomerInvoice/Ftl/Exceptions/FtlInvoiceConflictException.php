<?php

declare(strict_types=1);

namespace App\Domains\CustomerInvoice\Ftl\Exceptions;

use RuntimeException;

/**
 * A business-state conflict while creating or revising an FTL invoice
 * (ineligible Bilties, locked invoice, concurrent invoicing).
 */
final class FtlInvoiceConflictException extends RuntimeException {}
