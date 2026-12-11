<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PollVote extends Model
{
    protected $table = 'poll_votes';
    public $timestamps = false;

    protected $fillable = ['poll_id', 'option_id', 'user_id', 'created_at'];

    protected $casts = ['created_at' => 'datetime'];

    public function poll()
    {
        return $this->belongsTo(Poll::class, 'poll_id', 'id');
    }

    public function option()
    {
        return $this->belongsTo(PollOption::class, 'option_id', 'id');
    }
}
