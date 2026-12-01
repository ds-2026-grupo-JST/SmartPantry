using System;
using System.ComponentModel.DataAnnotations;

namespace SmartPantry.Pantries;

public class UpdatePantryItemDto
{
    [Range(typeof(decimal), "0", "999999999999.999999", ParseLimitsInInvariantCulture = true)]
    public decimal? Quantity { get; set; }

    [StringLength(PantryConsts.MaxUnitLength)]
    public string? Unit { get; set; }

    public DateOnly? ExpirationDate { get; set; }
}

public class CreatePantryItemDto : UpdatePantryItemDto
{
    public Guid ProductId { get; set; }
}
