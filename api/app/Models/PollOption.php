<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PollOption extends Model
{
    protected $table = 'poll_options';
    public $timestamps = false;

    protected $fillable = ['poll_id', 'label', 'position'];

    protected $casts = ['position' => 'integer'];

    public function poll()
    {
        return $this->belongsTo(Poll::class, 'poll_id', 'id');
    }

    public function votes()
    {
        return $this->hasMany(PollVote::class, 'option_id', 'id');
    }
}
