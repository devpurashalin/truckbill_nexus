<?php

namespace App\Domains\Tax;

/**
 * Server-authoritative transporter TDS calculation outcome.
 */
final readonly class TransporterTdsCalculationResult
{
    public function __construct(
        public string $calculatedRate,
        public string $applicableRate,
        public ?string $matchedRuleId,
        public ?string $ruleCode,
        public ?int $rulePriority,
        public ?string $panStatus,
        public string $declarationStatus,
        public ?int $goodsVehicleCount,
        public bool $overrideState,
        public string $explanation,
    ) {}

    /**
     * Informational notices for operators; they never block saving a Party.
     *
     * @return list<string>
     */
    public function warnings(): array
    {
        $warnings = [];

        if ($this->declarationStatus !== 'valid') {
            $warnings[] = 'TDS declaration has not been received. Applicable TDS will be deducted as per the configured TDS rules.';
        }

        if ($this->panStatus === 'inactive') {
            $warnings[] = 'PAN is inactive. Applicable TDS will be deducted as per the configured TDS rules for an inactive PAN.';
        }

        if ($this->overrideState) {
            $warnings[] = sprintf(
                'TDS is manually overridden to %s%% (the configured rules would apply %s%%).',
                $this->trimRate($this->applicableRate),
                $this->trimRate($this->calculatedRate),
            );
        }

        return $warnings;
    }

    private function trimRate(string $rate): string
    {
        return rtrim(rtrim($rate, '0'), '.');
    }

    /**
     * @return array{
     *     calculated_rate: string,
     *     applicable_rate: string,
     *     matched_rule_id: string|null,
     *     rule_code: string|null,
     *     rule_priority: int|null,
     *     pan_status: string|null,
     *     declaration_status: string,
     *     goods_vehicle_count: int|null,
     *     override_state: bool,
     *     explanation: string
     * }
     */
    public function toArray(): array
    {
        return [
            'calculated_rate' => $this->calculatedRate,
            'applicable_rate' => $this->applicableRate,
            'matched_rule_id' => $this->matchedRuleId,
            'rule_code' => $this->ruleCode,
            'rule_priority' => $this->rulePriority,
            'pan_status' => $this->panStatus,
            'declaration_status' => $this->declarationStatus,
            'goods_vehicle_count' => $this->goodsVehicleCount,
            'override_state' => $this->overrideState,
            'explanation' => $this->explanation,
        ];
    }
}
