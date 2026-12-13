<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Poll extends Model
{
    protected $table = 'polls';
    public $timestamps = false;

    protected $fillable = [
        'group_id',
        'creator_id',
        'title',
        'description',
        'closes_at',
        'completed_at',
        'multiple_choices',
        'created_at',
    ];

    protected $casts = [
        'closes_at' => 'datetime',
        'completed_at' => 'datetime',
        'multiple_choices' => 'boolean',
        'created_at' => 'datetime',
    ];

    public function group()
    {
        return $this->belongsTo(Group::class, 'group_id', 'id');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'creator_id', 'id');
    }

    public function options()
    {
        return $this->hasMany(PollOption::class, 'poll_id', 'id')->orderBy('position');
    }

    public function votes()
    {
        return $this->hasMany(PollVote::class, 'poll_id', 'id');
    }
}
