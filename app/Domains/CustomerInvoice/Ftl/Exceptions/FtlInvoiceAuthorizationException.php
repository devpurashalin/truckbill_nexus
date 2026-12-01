<?php

declare(strict_types=1);

namespace App\Domains\CustomerInvoice\Ftl\Exceptions;

use RuntimeException;

/**
 * The actor may not invoice (or revise invoices for) one of the selected Bilty workflows.
 */
final class FtlInvoiceAuthorizationException extends RuntimeException {}
