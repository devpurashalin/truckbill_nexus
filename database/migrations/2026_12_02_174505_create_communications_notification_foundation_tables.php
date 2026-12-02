<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('communication_events', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('code', 96)->unique();
            $table->string('name', 191);
            $table->string('category', 64);
            $table->boolean('mandatory')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('in_app_notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('recipient_user_id')->constrained('users')->cascadeOnDelete();
            $table->uuid('company_id')->nullable();
            $table->uuid('branch_id')->nullable();
            $table->string('event_code', 96);
            $table->string('category', 64);
            $table->string('title', 191);
            $table->text('body');
            $table->string('source_type', 191)->nullable();
            $table->string('source_id', 36)->nullable();
            $table->string('route_name', 128)->nullable();
            $table->json('route_params')->nullable();
            $table->string('dedupe_key', 191)->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->foreign('company_id')->references('id')->on('companies')->nullOnDelete();
            $table->foreign('branch_id')->references('id')->on('branches')->nullOnDelete();
            $table->index(['recipient_user_id', 'read_at', 'created_at'], 'in_app_notif_recipient_read_idx');
            $table->unique(['recipient_user_id', 'dedupe_key'], 'in_app_notif_recipient_dedupe_uniq');
        });

        Schema::create('notification_preferences', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->uuid('company_id')->nullable();
            $table->string('event_code', 96);
            $table->string('channel', 32);
            $table->boolean('enabled')->default(true);
            $table->timestamps();

            $table->foreign('company_id')->references('id')->on('companies')->cascadeOnDelete();
            $table->unique(['user_id', 'company_id', 'event_code', 'channel'], 'notification_preferences_unique');
        });

        Schema::create('communication_templates', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('event_code', 96);
            $table->string('channel', 32);
            $table->string('name', 191);
            $table->string('language', 16)->default('en');
            $table->string('subject', 255)->nullable();
            $table->text('body');
            $table->json('variables')->nullable();
            $table->string('provider_template_ref', 191)->nullable();
            $table->string('approval_status', 32)->default('approved');
            $table->unsignedInteger('version')->default(1);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['event_code', 'channel', 'is_active']);
        });

        Schema::create('communication_delivery_requests', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('company_id');
            $table->string('event_code', 96);
            $table->string('channel', 32);
            $table->uuid('template_id')->nullable();
            $table->string('status', 32);
            $table->string('dedupe_key', 191)->nullable();
            $table->json('payload')->nullable();
            $table->json('recipient_snapshot')->nullable();
            $table->timestamp('queued_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->foreign('company_id')->references('id')->on('companies')->cascadeOnDelete();
            $table->foreign('template_id')->references('id')->on('communication_templates')->nullOnDelete();
            $table->unique(['company_id', 'dedupe_key'], 'comm_delivery_req_dedupe_uniq');
            $table->index(['company_id', 'status', 'created_at'], 'comm_delivery_req_co_st_idx');
        });

        Schema::create('communication_delivery_attempts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('delivery_request_id');
            $table->unsignedSmallInteger('attempt_number');
            $table->string('status', 32);
            $table->string('provider_reference', 191)->nullable();
            $table->text('provider_response')->nullable();
            $table->timestamp('attempted_at');
            $table->timestamps();

            $table->foreign('delivery_request_id')->references('id')->on('communication_delivery_requests')->cascadeOnDelete();
            $table->index(['delivery_request_id', 'attempt_number'], 'comm_delivery_att_req_n_idx');
        });

        Schema::create('communication_consents', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('company_id');
            $table->string('subject_type', 64);
            $table->string('subject_id', 36);
            $table->string('channel', 32);
            $table->string('status', 32);
            $table->timestamp('consented_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            $table->foreign('company_id')->references('id')->on('companies')->cascadeOnDelete();
            $table->index(['company_id', 'subject_type', 'subject_id', 'channel'], 'comm_consents_lookup_idx');
        });

        Schema::create('communication_credit_ledger_entries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('company_id');
            $table->string('channel', 32);
            $table->string('entry_type', 32);
            $table->bigInteger('amount_micros');
            $table->string('reference_type', 64)->nullable();
            $table->string('reference_id', 36)->nullable();
            $table->string('remark', 512)->nullable();
            $table->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->foreign('company_id')->references('id')->on('companies')->cascadeOnDelete();
            $table->index(['company_id', 'channel', 'created_at'], 'comm_credit_ledger_co_ch_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('communication_credit_ledger_entries');
        Schema::dropIfExists('communication_consents');
        Schema::dropIfExists('communication_delivery_attempts');
        Schema::dropIfExists('communication_delivery_requests');
        Schema::dropIfExists('communication_templates');
        Schema::dropIfExists('notification_preferences');
        Schema::dropIfExists('in_app_notifications');
        Schema::dropIfExists('communication_events');
    }
};
