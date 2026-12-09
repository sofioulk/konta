<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CompanyNameMigrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_company_name_is_optional_and_accepts_255_characters_without_changing_auth_fields(): void
    {
        $user = User::factory()->create();
        $before = DB::table('users')->where('id', $user->id)->first();

        $this->assertNull($before->nom_entreprise);

        $companyName = str_repeat('A', 255);
        DB::table('users')->where('id', $user->id)->update(['nom_entreprise' => $companyName]);
        $after = DB::table('users')->where('id', $user->id)->first();

        $this->assertSame($companyName, $after->nom_entreprise);
        $this->assertSame($before->id, $after->id);
        $this->assertTrue($before->name === $after->name);
        $this->assertTrue($before->email === $after->email);
        $this->assertTrue(hash_equals($before->password, $after->password));
        $this->assertTrue($before->email_verified_at === $after->email_verified_at);
        $this->assertTrue($before->remember_token === $after->remember_token);
        $this->assertTrue($before->created_at === $after->created_at);
        $this->assertTrue($before->updated_at === $after->updated_at);
    }
}
